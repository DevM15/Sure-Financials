import { describe, expect, it } from "vitest";
import { decodeSession, encodeSession, getSessionSecret } from "./session";

describe("signed session cookie", () => {
  const secret = "test-secret-for-unit-tests-1234";

  it("round-trips a valid session state", () => {
    const token = encodeSession(
      { userId: 2, consentAt: "2026-12-23T10:00:00.000Z", doneActions: ["on-time", "on-time"] },
      secret,
    );
    expect(decodeSession(token, secret)).toEqual({
      userId: 2,
      consentAt: "2026-12-23T10:00:00.000Z",
      doneActions: ["on-time"],
    });
  });

  it("rejects tampered payloads or signatures", () => {
    const token = encodeSession({ userId: 1, consentAt: null, doneActions: [] }, secret);
    expect(decodeSession(token + "x", secret)).toBeNull();
    expect(decodeSession(token, "wrong-secret")).toBeNull();
    expect(decodeSession("not-a-token", secret)).toBeNull();
  });

  it("requires SESSION_SECRET >= 16 chars in production", () => {
    expect(() => getSessionSecret({ NODE_ENV: "production" })).toThrow();
    expect(() => getSessionSecret({ NODE_ENV: "production", SESSION_SECRET: "short" })).toThrow();
    expect(getSessionSecret({ NODE_ENV: "production", SESSION_SECRET: "a-very-long-secret-1234" })).toBe(
      "a-very-long-secret-1234",
    );
  });
});
