import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import type { DashboardResponse, DemoUser, SimulateResponse } from "@creditcoach/shared";
import { createApp, type AppOptions } from "./app";
import { openDatabase, type Db } from "./db/database";
import { seedIfEmpty } from "./db/seed";

const FIXED_NOW = new Date("2026-12-23T10:00:00Z");

interface TestContext {
  app: Express;
  db: Db;
}

function createTestApp(overrides: Partial<AppOptions> = {}): TestContext {
  const db = openDatabase(":memory:");
  seedIfEmpty(db, FIXED_NOW);
  const app = createApp({ db, sessionSecret: "test-secret", ...overrides });
  return { app, db };
}

function expectErrorShape(res: { body: unknown }, code: string): void {
  expect(res.body).toEqual({ error: { code, message: expect.any(String) } });
  const body = res.body as { error: { message: string } };
  expect(body.error.message.length).toBeGreaterThan(0);
}

function getSetCookie(res: { headers: Record<string, unknown> }): string {
  const header = res.headers["set-cookie"];
  const first = Array.isArray(header) ? header[0] : header;
  if (typeof first !== "string") throw new Error("Expected a Set-Cookie header");
  return first;
}

function getSetCookies(res: { headers: Record<string, unknown> }): string[] {
  const header = res.headers["set-cookie"];
  if (Array.isArray(header)) return header.filter((value): value is string => typeof value === "string");
  return typeof header === "string" ? [header] : [];
}

function cookiePair(setCookie: string): string {
  return setCookie.split(";")[0];
}

async function login(app: Express, userId = 1) {
  const agent = request.agent(app);
  await agent.post("/api/login").send({ userId }).expect(200);
  return agent;
}

async function readyAgent(app: Express, userId = 1) {
  const agent = await login(app, userId);
  await agent.post("/api/consent").expect(200);
  return agent;
}

describe("API", () => {
  let ctx: TestContext;

  beforeEach(() => {
    ctx = createTestApp();
  });

  afterEach(() => {
    ctx.db.close();
  });

  describe("public endpoints and headers", () => {
    it("lists the three demo profiles without auth or report details", async () => {
      const res = await request(ctx.app).get("/api/demo-users").expect(200);
      const users = res.body as DemoUser[];
      expect(users).toHaveLength(3);
      expect(users.map((u) => u.id)).toEqual([1, 2, 3]);
      expect(users.map((u) => u.name)).toEqual([
        "Asha, high card use",
        "Ravi, missed payments",
        "Meera, short history",
      ]);
      for (const user of users) {
        expect(Object.keys(user).sort()).toEqual(["description", "id", "name"]);
      }
    });

    it("sends helmet security headers and hides x-powered-by", async () => {
      const res = await request(ctx.app).get("/api/demo-users").expect(200);
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["x-powered-by"]).toBeUndefined();
    });

    it("returns a JSON 404 for unknown API routes", async () => {
      const res = await request(ctx.app).get("/api/does-not-exist").expect(404);
      expectErrorShape(res, "NOT_FOUND");
    });

    it("rejects malformed JSON with the error shape", async () => {
      const res = await request(ctx.app)
        .post("/api/login")
        .set("Content-Type", "application/json")
        .send('{"userId":')
        .expect(400);
      expectErrorShape(res, "INVALID_JSON");
    });

    it("rejects oversized bodies", async () => {
      const res = await request(ctx.app)
        .post("/api/login")
        .send({ userId: 1, padding: "x".repeat(20_000) })
        .expect(413);
      expectErrorShape(res, "PAYLOAD_TOO_LARGE");
    });
  });

  describe("authentication", () => {
    it("requires a session cookie for every non-public endpoint", async () => {
      const dashboard = await request(ctx.app).get("/api/dashboard").expect(401);
      expectErrorShape(dashboard, "UNAUTHENTICATED");

      const simulate = await request(ctx.app).post("/api/simulate").send({}).expect(401);
      expectErrorShape(simulate, "UNAUTHENTICATED");

      const action = await request(ctx.app)
        .put("/api/actions/pay-down")
        .send({ done: true })
        .expect(401);
      expectErrorShape(action, "UNAUTHENTICATED");

      const consent = await request(ctx.app).post("/api/consent").expect(401);
      expectErrorShape(consent, "UNAUTHENTICATED");

      const logout = await request(ctx.app).post("/api/logout").expect(401);
      expectErrorShape(logout, "UNAUTHENTICATED");

      const remove = await request(ctx.app).delete("/api/me/data").expect(401);
      expectErrorShape(remove, "UNAUTHENTICATED");
    });

    it("logs in with a signed, httpOnly, sameSite=lax cookie", async () => {
      const res = await request(ctx.app).post("/api/login").send({ userId: 1 }).expect(200);
      expect(res.body).toEqual({
        ok: true,
        user: {
          id: 1,
          name: "Asha, high card use",
          description: "Uses most of her card limit and has one late payment on record.",
        },
      });
      const setCookie = getSetCookie(res);
      expect(setCookie).toMatch(/^session=s%3A1\./);
      expect(setCookie).toMatch(/HttpOnly/i);
      expect(setCookie).toMatch(/SameSite=Lax/i);
      expect(setCookie).toMatch(/Path=\//i);
      expect(setCookie).not.toMatch(/Secure/i);

      const hint = getSetCookies(res).find((cookie) => cookie.startsWith("cc_session_hint="));
      expect(hint).toBeDefined();
      expect(hint).toMatch(/^cc_session_hint=1;/);
      expect(hint).not.toMatch(/HttpOnly/i);
      expect(hint).toMatch(/SameSite=Lax/i);
    });

    it("marks the cookie Secure in production", async () => {
      const prod = createTestApp({ isProduction: true });
      try {
        const res = await request(prod.app).post("/api/login").send({ userId: 1 }).expect(200);
        expect(getSetCookie(res)).toMatch(/Secure/i);
      } finally {
        prod.db.close();
      }
    });

    it("rejects tampered, unsigned and forged cookies", async () => {
      const loginRes = await request(ctx.app).post("/api/login").send({ userId: 1 }).expect(200);
      const pair = cookiePair(getSetCookie(loginRes));

      const tampered = pair.replace(/^session=s%3A1\./, "session=s%3A2.");
      expect(tampered).not.toBe(pair);
      const tamperedRes = await request(ctx.app)
        .get("/api/dashboard")
        .set("Cookie", tampered)
        .expect(401);
      expectErrorShape(tamperedRes, "UNAUTHENTICATED");

      await request(ctx.app).get("/api/dashboard").set("Cookie", "session=1").expect(401);
      await request(ctx.app).get("/api/dashboard").set("Cookie", "session=s%3A1.forged").expect(401);
    });

    it("rejects invalid login input", async () => {
      const badBodies: unknown[] = [
        {},
        { userId: "1" },
        { userId: 1.5 },
        { userId: 0 },
        { userId: -1 },
        { userId: null },
        { userId: 1, role: "admin" },
        [],
      ];
      for (const body of badBodies) {
        const res = await request(ctx.app).post("/api/login").send(body as object).expect(400);
        expectErrorShape(res, "INVALID_INPUT");
      }

      const missing = await request(ctx.app).post("/api/login").send({ userId: 99 }).expect(404);
      expectErrorShape(missing, "USER_NOT_FOUND");
    });

    it("logs out and clears the session", async () => {
      const agent = await readyAgent(ctx.app);
      await agent.get("/api/dashboard").expect(200);
      const logout = await agent.post("/api/logout").expect(200);
      expect(logout.body).toEqual({ ok: true });
      const cleared = getSetCookie(logout);
      expect(cleared).toMatch(/^session=;/);
      expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
      expect(cleared).toMatch(/HttpOnly/i);
      const clearedHint = getSetCookies(logout).find((cookie) =>
        cookie.startsWith("cc_session_hint="),
      );
      expect(clearedHint).toMatch(/^cc_session_hint=;/);

      const after = await agent.get("/api/dashboard").expect(401);
      expectErrorShape(after, "UNAUTHENTICATED");
    });
  });

  describe("consent", () => {
    it("returns 403 until consent is accepted", async () => {
      const agent = await login(ctx.app);

      const dashboard = await agent.get("/api/dashboard").expect(403);
      expectErrorShape(dashboard, "CONSENT_REQUIRED");

      const simulate = await agent.post("/api/simulate").send({}).expect(403);
      expectErrorShape(simulate, "CONSENT_REQUIRED");

      const action = await agent.put("/api/actions/keep-old").send({ done: true }).expect(403);
      expectErrorShape(action, "CONSENT_REQUIRED");

      const consent = await agent.post("/api/consent").expect(200);
      expect(typeof (consent.body as { acceptedAt: string }).acceptedAt).toBe("string");

      await agent.get("/api/dashboard").expect(200);
      await agent.post("/api/simulate").send({}).expect(200);
      await agent.put("/api/actions/keep-old").send({ done: true }).expect(200);
    });

    it("accepting consent twice is safe and keeps one record", async () => {
      const agent = await login(ctx.app);
      await agent.post("/api/consent").expect(200);
      await agent.post("/api/consent").expect(200);
      const row = ctx.db
        .prepare("SELECT COUNT(*) AS count FROM consents WHERE user_id = 1")
        .get() as { count: number };
      expect(row.count).toBe(1);
    });
  });

  describe("dashboard", () => {
    it("returns the expected score, band, factors, history and actions for all three profiles", async () => {
      const expected = [
        {
          id: 1,
          name: "Asha, high card use",
          score: 672,
          band: "Fair",
          actionIds: ["pay-down", "on-time", "pause-credit", "keep-old"],
          gains: [99, 52, 9, null],
        },
        {
          id: 2,
          name: "Ravi, missed payments",
          score: 592,
          band: "Needs work",
          actionIds: ["on-time", "pay-down", "pause-credit", "keep-old"],
          gains: [53, 45, 36, null],
        },
        {
          id: 3,
          name: "Meera, short history",
          score: 756,
          band: "Good",
          actionIds: ["pause-credit", "keep-old"],
          gains: [21, null],
        },
      ] as const;

      for (const exp of expected) {
        const agent = await readyAgent(ctx.app, exp.id);
        const res = await agent.get("/api/dashboard").expect(200);
        const body = res.body as DashboardResponse;

        expect(body.user.id).toBe(exp.id);
        expect(body.user.name).toBe(exp.name);
        expect(body.score).toBe(exp.score);
        expect(body.band).toBe(exp.band);

        expect(body.factors).toHaveLength(5);
        expect(body.factors.map((f) => f.id)).toEqual([
          "payments",
          "utilisation",
          "age",
          "mix",
          "enquiries",
        ]);
        for (const factor of body.factors) {
          expect(["good", "okay", "needs_attention"]).toContain(factor.status);
          expect(factor.reason.length).toBeGreaterThan(0);
          expect(factor.weight).toBeGreaterThan(0);
        }

        expect(body.history.map((h) => h.month)).toEqual([
          "2026-07",
          "2026-08",
          "2026-09",
          "2026-10",
          "2026-11",
          "2026-12",
        ]);
        expect(body.history[body.history.length - 1].score).toBe(exp.score);

        expect(body.actions.map((a) => a.id)).toEqual([...exp.actionIds]);
        expect(body.actions.map((a) => a.estimatedGain)).toEqual([...exp.gains]);
        expect(body.actions.every((a) => a.done === false)).toBe(true);

        expect(body.simulator).toEqual({
          cardLimit: exp.id === 1 ? 100_000 : exp.id === 2 ? 50_000 : 40_000,
          cardBalance: exp.id === 1 ? 68_000 : exp.id === 2 ? 20_000 : 6_000,
          latePayments: exp.id === 1 ? 1 : exp.id === 2 ? 3 : 0,
          enquiries: exp.id === 1 ? 1 : exp.id === 2 ? 3 : 2,
        });
      }
    });
  });

  describe("simulator", () => {
    it("returns the simulated score and delta without saving anything", async () => {
      const agent = await readyAgent(ctx.app, 1);

      const res = await agent.post("/api/simulate").send({ cardBalance: 30_000 }).expect(200);
      expect(res.body as SimulateResponse).toEqual({ score: 771, delta: 99 });

      const late = await agent.post("/api/simulate").send({ latePayments: 0 }).expect(200);
      expect(late.body).toEqual({ score: 724, delta: 52 });

      const enquiries = await agent.post("/api/simulate").send({ enquiries: 0 }).expect(200);
      expect(enquiries.body).toEqual({ score: 681, delta: 9 });

      const boundary = await agent.post("/api/simulate").send({ cardBalance: 100_000 }).expect(200);
      expect(boundary.body).toEqual({ score: 627, delta: -45 });

      const empty = await agent.post("/api/simulate").expect(200);
      expect(empty.body).toEqual({ score: 672, delta: 0 });

      const dashboard = await agent.get("/api/dashboard").expect(200);
      const body = dashboard.body as DashboardResponse;
      expect(body.score).toBe(672);
      expect(body.history[body.history.length - 1].score).toBe(672);
    });

    it("uses the logged-in user's report", async () => {
      const ravi = await readyAgent(ctx.app, 2);
      const res = await ravi.post("/api/simulate").send({ enquiries: 0 }).expect(200);
      expect(res.body).toEqual({ score: 628, delta: 36 });
    });

    it("rejects bad simulator input", async () => {
      const agent = await readyAgent(ctx.app, 1);
      const badBodies: unknown[] = [
        { cardBalance: -1 },
        { cardBalance: 100_001 },
        { cardBalance: 1.5 },
        { cardBalance: "30000" },
        { latePayments: -1 },
        { latePayments: 7 },
        { latePayments: 2.5 },
        { enquiries: -1 },
        { enquiries: 7 },
        { enquiries: "2" },
        { cardLimit: 200_000 },
        { extra: true },
        [1, 2, 3],
      ];
      for (const body of badBodies) {
        const res = await agent.post("/api/simulate").send(body as object).expect(400);
        expectErrorShape(res, "INVALID_INPUT");
      }

      const meera = await readyAgent(ctx.app, 3);
      const overLimit = await meera.post("/api/simulate").send({ cardBalance: 40_001 }).expect(400);
      expectErrorShape(overLimit, "INVALID_INPUT");
      const atLimit = await meera.post("/api/simulate").send({ cardBalance: 40_000 }).expect(200);
      expect(atLimit.body).toHaveProperty("score");
    });
  });

  describe("completed actions", () => {
    it("saves done state, is idempotent, and persists across sessions", async () => {
      const agent = await readyAgent(ctx.app, 1);

      const mark = await agent.put("/api/actions/pay-down").send({ done: true }).expect(200);
      expect(mark.body).toEqual({ id: "pay-down", done: true });

      // Marking the same action done twice is harmless and keeps one row.
      await agent.put("/api/actions/pay-down").send({ done: true }).expect(200);
      const row = ctx.db
        .prepare("SELECT COUNT(*) AS count FROM completed_actions WHERE user_id = 1")
        .get() as { count: number };
      expect(row.count).toBe(1);

      await agent.put("/api/actions/on-time").send({ done: true }).expect(200);

      const dashboard = await agent.get("/api/dashboard").expect(200);
      const actions = (dashboard.body as DashboardResponse).actions;
      expect(actions.find((a) => a.id === "pay-down")!.done).toBe(true);
      expect(actions.find((a) => a.id === "on-time")!.done).toBe(true);
      expect(actions.find((a) => a.id === "pause-credit")!.done).toBe(false);
      expect(actions.find((a) => a.id === "keep-old")!.done).toBe(false);

      // A fresh session for the same user still sees the saved state.
      const freshAgent = await readyAgent(ctx.app, 1);
      const fresh = await freshAgent.get("/api/dashboard").expect(200);
      const freshActions = (fresh.body as DashboardResponse).actions;
      expect(freshActions.filter((a) => a.done).map((a) => a.id)).toEqual(["pay-down", "on-time"]);

      // Marking an action as not done removes it.
      const unmark = await agent.put("/api/actions/pay-down").send({ done: false }).expect(200);
      expect(unmark.body).toEqual({ id: "pay-down", done: false });
      const after = await agent.get("/api/dashboard").expect(200);
      const afterActions = (after.body as DashboardResponse).actions;
      expect(afterActions.find((a) => a.id === "pay-down")!.done).toBe(false);
      expect(afterActions.find((a) => a.id === "on-time")!.done).toBe(true);

      // Users do not share completed actions.
      const otherAgent = await readyAgent(ctx.app, 2);
      const other = await otherAgent.get("/api/dashboard").expect(200);
      expect((other.body as DashboardResponse).actions.every((a) => a.done === false)).toBe(true);
    });

    it("does not change the real score when actions are marked done", async () => {
      const agent = await readyAgent(ctx.app, 1);
      await agent.put("/api/actions/pay-down").send({ done: true }).expect(200);
      const dashboard = await agent.get("/api/dashboard").expect(200);
      expect((dashboard.body as DashboardResponse).score).toBe(672);
    });

    it("rejects unknown action ids and bad bodies", async () => {
      const agent = await readyAgent(ctx.app, 1);

      const unknown = await agent.put("/api/actions/take-loan").send({ done: true }).expect(400);
      expectErrorShape(unknown, "INVALID_INPUT");

      const badBodies: unknown[] = [{}, { done: "yes" }, { done: 1 }, { done: true, extra: 1 }];
      for (const body of badBodies) {
        const res = await agent
          .put("/api/actions/pay-down")
          .send(body as object)
          .expect(400);
        expectErrorShape(res, "INVALID_INPUT");
      }
    });
  });

  describe("delete my data", () => {
    it("removes saved actions and consent, logs out, and leaves other users alone", async () => {
      // User 1: grab a raw cookie so we can reuse it after deletion.
      const loginRes = await request(ctx.app).post("/api/login").send({ userId: 1 }).expect(200);
      const user1Cookie = cookiePair(getSetCookie(loginRes));
      await request(ctx.app).post("/api/consent").set("Cookie", user1Cookie).expect(200);
      await request(ctx.app)
        .put("/api/actions/pay-down")
        .set("Cookie", user1Cookie)
        .send({ done: true })
        .expect(200);

      // User 2 has consent and a completed action too.
      const user2 = await readyAgent(ctx.app, 2);
      await user2.put("/api/actions/on-time").send({ done: true }).expect(200);

      const del = await request(ctx.app).delete("/api/me/data").set("Cookie", user1Cookie).expect(204);
      const cleared = getSetCookie(del);
      expect(cleared).toMatch(/^session=;/);
      expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
      const clearedHint = getSetCookies(del).find((cookie) => cookie.startsWith("cc_session_hint="));
      expect(clearedHint).toMatch(/^cc_session_hint=;/);

      // The response clears the cookie. A copied old cookie is stateless, so it
      // still identifies the demo user but has no consent and no saved data.
      const stale = await request(ctx.app)
        .get("/api/dashboard")
        .set("Cookie", user1Cookie)
        .expect(403);
      expectErrorShape(stale, "CONSENT_REQUIRED");

      // Consent and completed actions for user 1 are gone from the database.
      const consentCount = ctx.db
        .prepare("SELECT COUNT(*) AS count FROM consents WHERE user_id = 1")
        .get() as { count: number };
      expect(consentCount.count).toBe(0);
      const actionCount = ctx.db
        .prepare("SELECT COUNT(*) AS count FROM completed_actions WHERE user_id = 1")
        .get() as { count: number };
      expect(actionCount.count).toBe(0);

      // Logging back in requires consent again and shows no done actions.
      const again = await login(ctx.app, 1);
      const blocked = await again.get("/api/dashboard").expect(403);
      expectErrorShape(blocked, "CONSENT_REQUIRED");
      await again.post("/api/consent").expect(200);
      const after = await again.get("/api/dashboard").expect(200);
      expect((after.body as DashboardResponse).actions.every((a) => a.done === false)).toBe(true);

      // User 2 is untouched.
      const user2Res = await user2.get("/api/dashboard").expect(200);
      expect(
        (user2Res.body as DashboardResponse).actions.find((a) => a.id === "on-time")!.done,
      ).toBe(true);
      const user2Consent = ctx.db
        .prepare("SELECT COUNT(*) AS count FROM consents WHERE user_id = 2")
        .get() as { count: number };
      expect(user2Consent.count).toBe(1);
    });

    it("works even when consent was never accepted and logs the browser out", async () => {
      const agent = await login(ctx.app, 3);
      const del = await agent.delete("/api/me/data").expect(204);
      expect(getSetCookie(del)).toMatch(/^session=;/);
      await agent.get("/api/dashboard").expect(401);

      const counts = ctx.db
        .prepare("SELECT COUNT(*) AS count FROM completed_actions WHERE user_id = 3")
        .get() as { count: number };
      expect(counts.count).toBe(0);
    });
  });

  describe("rate limiting", () => {
    it("returns 429 with the error shape once the basic limit is exceeded", async () => {
      const limited = createTestApp({ rateLimit: { windowMs: 60_000, limit: 2 } });
      try {
        await request(limited.app).get("/api/demo-users").expect(200);
        await request(limited.app).get("/api/demo-users").expect(200);
        const res = await request(limited.app).get("/api/demo-users").expect(429);
        expectErrorShape(res, "RATE_LIMITED");
      } finally {
        limited.db.close();
      }
    });
  });
});
