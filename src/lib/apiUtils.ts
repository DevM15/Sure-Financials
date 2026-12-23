import { NextResponse } from "next/server";
import type { z } from "zod";
import type { ApiErrorBody } from "./types";
import { defaultBureau } from "./bureau";
import {
  decodeSession,
  encodeSession,
  getSessionSecret,
  isProductionEnv,
  parseCookieHeader,
  SESSION_COOKIE,
  SESSION_HINT_COOKIE,
  type SessionState,
} from "./session";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function jsonError(status: number, code: string, message: string): NextResponse<ApiErrorBody> {
  return NextResponse.json({ error: { code, message } }, { status });
}

export function handleRouteError(err: unknown): NextResponse<ApiErrorBody> {
  if (err instanceof HttpError) {
    return jsonError(err.status, err.code, err.message);
  }
  console.error("Unexpected API error:", err);
  return jsonError(500, "INTERNAL_ERROR", "Something went wrong. Please try again.");
}

export async function parseJsonBody(request: Request, allowEmpty = false): Promise<unknown> {
  const text = await request.text();
  if (!text.trim()) {
    if (allowEmpty) return {};
    throw new HttpError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
}

export function parseWith<T>(schema: z.ZodType<T>, input: unknown): T {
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

export function getSessionFromRequest(request: Request): SessionState | null {
  const raw = parseCookieHeader(request.headers.get("cookie"), SESSION_COOKIE);
  const session = decodeSession(raw, getSessionSecret());
  if (!session) return null;
  if (!defaultBureau.getUser(session.userId)) return null;
  return session;
}

export function requireAuth(request: Request): SessionState {
  const session = getSessionFromRequest(request);
  if (!session) {
    throw new HttpError(401, "UNAUTHENTICATED", "Please choose a demo profile to continue.");
  }
  return session;
}

export function requireConsent(session: SessionState): void {
  if (!session.consentAt) {
    throw new HttpError(
      403,
      "CONSENT_REQUIRED",
      "Please accept the consent notice before continuing.",
    );
  }
}

export function attachSessionCookies(response: NextResponse, state: SessionState): void {
  const secure = isProductionEnv();
  response.cookies.set(SESSION_COOKIE, encodeSession(state, getSessionSecret()), {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
  });
  response.cookies.set(SESSION_HINT_COOKIE, "1", {
    httpOnly: false,
    sameSite: "lax",
    secure,
    path: "/",
  });
}

export function clearSessionCookies(response: NextResponse): void {
  const secure = isProductionEnv();
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 0,
  });
  response.cookies.set(SESSION_HINT_COOKIE, "", {
    httpOnly: false,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 0,
  });
}
