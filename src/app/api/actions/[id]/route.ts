import { NextResponse } from "next/server";
import { z } from "zod";
import {
  attachSessionCookies,
  handleRouteError,
  HttpError,
  parseJsonBody,
  parseWith,
  requireAuth,
  requireConsent,
} from "@/lib/apiUtils";
import { isActionId } from "@/lib/recommendations";

const actionBodySchema = z.strictObject({
  done: z.boolean(),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireAuth(request);
    requireConsent(session);

    const { id } = await context.params;
    if (!isActionId(id)) {
      throw new HttpError(400, "INVALID_INPUT", "Unknown action id.");
    }

    const body = await parseJsonBody(request);
    const { done } = parseWith(actionBodySchema, body);

    const nextDone = new Set(session.doneActions);
    if (done) {
      nextDone.add(id);
    } else {
      nextDone.delete(id);
    }

    const response = NextResponse.json({ id, done });
    attachSessionCookies(response, { ...session, doneActions: Array.from(nextDone) });
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}
