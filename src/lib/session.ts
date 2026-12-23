import crypto from "node:crypto";
import type { ActionId } from "./types";
import { isActionId } from "./recommendations";

export const SESSION_COOKIE = "cc_state";
export const SESSION_HINT_COOKIE = "cc_session_hint";

const DEV_FALLBACK_SECRET = "creditcoach-local-dev-secret-not-for-production";

export interface SessionState {
  userId: number;
  consentAt: string | null;
  doneActions: ActionId[];
}

export function getSessionSecret(env: NodeJS.ProcessEnv = process.env): string {
  const isProduction = env.NODE_ENV === "production";
  const secret = env.SESSION_SECRET?.trim();
  if (isProduction && (!secret || secret.length < 16)) {
    throw new Error(
      "SESSION_SECRET must be set to a random string of at least 16 characters in production.",
    );
  }
  return secret || DEV_FALLBACK_SECRET;
}

export function isProductionEnv(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === "production";
}

function signPayload(encodedPayload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

export function encodeSession(state: SessionState, secret: string = getSessionSecret()): string {
  const payload: SessionState = {
    userId: state.userId,
    consentAt: state.consentAt,
    doneActions: Array.from(new Set(state.doneActions)),
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(encoded, secret);
  return `${encoded}.${sig}`;
}

export function decodeSession(
  rawCookie: string | undefined,
  secret: string = getSessionSecret(),
): SessionState | null {
  if (!rawCookie || typeof rawCookie !== "string") return null;
  const dot = rawCookie.indexOf(".");
  if (dot <= 0 || dot === rawCookie.length - 1) return null;

  const encoded = rawCookie.slice(0, dot);
  const providedSig = rawCookie.slice(dot + 1);
  const expectedSig = signPayload(encoded, secret);

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.userId !== "number" || !Number.isSafeInteger(obj.userId) || obj.userId <= 0) {
      return null;
    }
    const consentAt = typeof obj.consentAt === "string" ? obj.consentAt : null;
    const doneActions = Array.isArray(obj.doneActions)
      ? obj.doneActions.filter((id): id is ActionId => typeof id === "string" && isActionId(id))
      : [];
    return { userId: obj.userId, consentAt, doneActions };
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    if (key === name) {
      return decodeURIComponent(trimmed.slice(eq + 1).trim());
    }
  }
  return undefined;
}
