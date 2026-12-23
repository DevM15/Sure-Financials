import path from "node:path";
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type {
  ActionItem,
  ApiErrorBody,
  CreditReport,
  DashboardResponse,
  DemoUser,
  HistoryPoint,
  SimulateResponse,
} from "@creditcoach/shared";
import { MockBureau, type BureauProvider } from "./bureau";
import type { Db } from "./db/database";
import { buildRecommendations, isActionId } from "./services/recommendations";
import { scoreReport } from "./services/scoreEngine";

const SESSION_COOKIE = "session";
// Non-secret, readable hint so the client can skip a guaranteed-401 session check.
const SESSION_HINT_COOKIE = "cc_session_hint";

export interface AppOptions {
  db: Db;
  sessionSecret: string;
  isProduction?: boolean;
  bureau?: BureauProvider;
  staticDir?: string;
  rateLimit?: { windowMs: number; limit: number };
}

type AuthedRequest = Request & { userId: number };

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

function sendError(res: Response, status: number, code: string, message: string): void {
  const body: ApiErrorBody = { error: { code, message } };
  res.status(status).json(body);
}

function userIdOf(req: Request): number {
  return (req as AuthedRequest).userId;
}

const loginSchema = z.strictObject({
  userId: z.number().int().positive(),
});

const simulateSchema = z.strictObject({
  cardBalance: z.number().int().min(0).optional(),
  latePayments: z.number().int().min(0).max(6).optional(),
  enquiries: z.number().int().min(0).max(6).optional(),
});

const actionBodySchema = z.strictObject({
  done: z.boolean(),
});

function parseWith<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue && issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
    throw new HttpError(
      400,
      "INVALID_INPUT",
      issue ? `${field}${issue.message}` : "Invalid input.",
    );
  }
  return result.data;
}

interface UserRow {
  id: number;
  name: string;
  description: string;
}

interface HistoryRow {
  month: string;
  score: number;
}

export function createApp(options: AppOptions): express.Express {
  const { db, sessionSecret, isProduction = false, staticDir } = options;
  const bureau = options.bureau ?? new MockBureau(db);
  const limitOptions = options.rateLimit ?? { windowMs: 60_000, limit: 300 };

  if (!sessionSecret) throw new Error("sessionSecret is required");

  const app = express();
  if (isProduction) app.set("trust proxy", 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          ...(isProduction ? {} : { "upgrade-insecure-requests": null }),
        },
      },
    }),
  );
  app.use(express.json({ limit: "10kb" }));
  app.use(cookieParser(sessionSecret));
  app.use(
    "/api",
    rateLimit({
      windowMs: limitOptions.windowMs,
      limit: limitOptions.limit,
      standardHeaders: true,
      legacyHeaders: false,
      handler: (_req, res) => {
        sendError(res, 429, "RATE_LIMITED", "Too many requests. Please wait a moment and try again.");
      },
    }),
  );

  const cookieOptions = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isProduction,
    path: "/",
  };
  const hintCookieOptions = { ...cookieOptions, httpOnly: false };

  const requireAuth: RequestHandler = (req, res, next) => {
    const raw: unknown = req.signedCookies[SESSION_COOKIE];
    const userId = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : NaN;
    if (!Number.isSafeInteger(userId)) {
      sendError(res, 401, "UNAUTHENTICATED", "Please choose a demo profile to continue.");
      return;
    }
    const user = db.prepare("SELECT id FROM users WHERE id = ?").get(userId);
    if (!user) {
      sendError(res, 401, "UNAUTHENTICATED", "Please choose a demo profile to continue.");
      return;
    }
    (req as AuthedRequest).userId = userId;
    next();
  };

  const requireConsent: RequestHandler = (req, res, next) => {
    const consent = db
      .prepare("SELECT 1 AS ok FROM consents WHERE user_id = ?")
      .get(userIdOf(req));
    if (!consent) {
      sendError(
        res,
        403,
        "CONSENT_REQUIRED",
        "Please accept the consent notice before continuing.",
      );
      return;
    }
    next();
  };

  const getReportOrThrow = (userId: number): CreditReport => {
    const report = bureau.getReport(userId);
    if (!report) throw new HttpError(404, "REPORT_NOT_FOUND", "No credit report found for this profile.");
    return report;
  };

  app.get("/api/demo-users", (_req, res) => {
    const users = db
      .prepare("SELECT id, name, description FROM users ORDER BY id")
      .all() as DemoUser[];
    res.json(users);
  });

  app.post("/api/login", (req, res) => {
    const { userId } = parseWith(loginSchema, req.body);
    const user = db
      .prepare("SELECT id, name, description FROM users WHERE id = ?")
      .get(userId) as UserRow | undefined;
    if (!user) throw new HttpError(404, "USER_NOT_FOUND", "Demo profile not found.");
    res.cookie(SESSION_COOKIE, String(user.id), { ...cookieOptions, signed: true });
    res.cookie(SESSION_HINT_COOKIE, "1", hintCookieOptions);
    res.json({ ok: true, user });
  });

  app.post("/api/logout", requireAuth, (_req, res) => {
    res.clearCookie(SESSION_COOKIE, cookieOptions);
    res.clearCookie(SESSION_HINT_COOKIE, hintCookieOptions);
    res.json({ ok: true });
  });

  app.post("/api/consent", requireAuth, (req, res) => {
    const userId = userIdOf(req);
    db.prepare(
      "INSERT INTO consents (user_id, accepted_at) VALUES (?, ?) ON CONFLICT(user_id) DO NOTHING",
    ).run(userId, new Date().toISOString());
    const row = db
      .prepare("SELECT accepted_at FROM consents WHERE user_id = ?")
      .get(userId) as { accepted_at: string };
    res.json({ acceptedAt: row.accepted_at });
  });

  app.get("/api/dashboard", requireAuth, requireConsent, (req, res) => {
    const userId = userIdOf(req);
    const user = db
      .prepare("SELECT id, name, description FROM users WHERE id = ?")
      .get(userId) as UserRow;
    const report = getReportOrThrow(userId);
    const result = scoreReport(report);
    const history = db
      .prepare("SELECT month, score FROM score_history WHERE user_id = ? ORDER BY month ASC")
      .all(userId) as HistoryPoint[];
    const doneRows = db
      .prepare("SELECT action_id FROM completed_actions WHERE user_id = ?")
      .all(userId) as Array<{ action_id: string }>;
    const doneIds = new Set(doneRows.map((r) => r.action_id));
    const actions: ActionItem[] = buildRecommendations(report).map((action) => ({
      ...action,
      done: doneIds.has(action.id),
    }));

    const body: DashboardResponse = {
      user: { id: user.id, name: user.name, description: user.description },
      score: result.score,
      band: result.band,
      factors: result.factors,
      history,
      actions,
      simulator: {
        cardLimit: report.cardLimit,
        cardBalance: report.cardBalance,
        latePayments: report.latePayments24m,
        enquiries: report.enquiries6m,
      },
    };
    res.json(body);
  });

  app.post("/api/simulate", requireAuth, requireConsent, (req, res) => {
    const userId = userIdOf(req);
    const report = getReportOrThrow(userId);
    const input = parseWith(simulateSchema, req.body === undefined ? {} : req.body);

    if (input.cardBalance !== undefined && input.cardBalance > report.cardLimit) {
      throw new HttpError(
        400,
        "INVALID_INPUT",
        "cardBalance: cannot be more than your card limit.",
      );
    }

    const simulated: CreditReport = {
      ...report,
      ...(input.cardBalance !== undefined ? { cardBalance: input.cardBalance } : {}),
      ...(input.latePayments !== undefined ? { latePayments24m: input.latePayments } : {}),
      ...(input.enquiries !== undefined ? { enquiries6m: input.enquiries } : {}),
    };
    const score = scoreReport(simulated).score;
    const body: SimulateResponse = { score, delta: score - scoreReport(report).score };
    res.json(body);
  });

  app.put("/api/actions/:id", requireAuth, requireConsent, (req, res) => {
    const userId = userIdOf(req);
    const actionId = typeof req.params.id === "string" ? req.params.id : "";
    if (!isActionId(actionId)) {
      throw new HttpError(400, "INVALID_INPUT", "Unknown action id.");
    }
    const { done } = parseWith(actionBodySchema, req.body);

    if (done) {
      db.prepare(
        `INSERT INTO completed_actions (user_id, action_id, completed_at)
         VALUES (?, ?, ?) ON CONFLICT(user_id, action_id) DO NOTHING`,
      ).run(userId, actionId, new Date().toISOString());
    } else {
      db.prepare("DELETE FROM completed_actions WHERE user_id = ? AND action_id = ?").run(
        userId,
        actionId,
      );
    }
    res.json({ id: actionId, done });
  });

  app.delete("/api/me/data", requireAuth, (req, res) => {
    const userId = userIdOf(req);
    const erase = db.transaction(() => {
      db.prepare("DELETE FROM completed_actions WHERE user_id = ?").run(userId);
      db.prepare("DELETE FROM consents WHERE user_id = ?").run(userId);
    });
    erase();
    res.clearCookie(SESSION_COOKIE, cookieOptions);
    res.clearCookie(SESSION_HINT_COOKIE, hintCookieOptions);
    res.status(204).end();
  });

  app.use("/api", (_req, res) => {
    sendError(res, 404, "NOT_FOUND", "API endpoint not found.");
  });

  if (staticDir) {
    app.use(express.static(staticDir));
    app.use((req, res, next) => {
      if (req.method === "GET" && !req.path.startsWith("/api")) {
        res.sendFile(path.join(staticDir, "index.html"));
        return;
      }
      next();
    });
  }

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof HttpError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    const bodyError = err as { type?: string } | null;
    if (bodyError?.type === "entity.parse.failed") {
      sendError(res, 400, "INVALID_JSON", "Request body must be valid JSON.");
      return;
    }
    if (bodyError?.type === "entity.too.large") {
      sendError(res, 413, "PAYLOAD_TOO_LARGE", "Request body is too large.");
      return;
    }
    console.error("Unexpected error:", err);
    sendError(res, 500, "INTERNAL_ERROR", "Something went wrong. Please try again.");
  });

  return app;
}
