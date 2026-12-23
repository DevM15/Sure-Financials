import { NextResponse } from "next/server";
import { z } from "zod";
import {
  attachSessionCookies,
  handleRouteError,
  HttpError,
  parseJsonBody,
  parseWith,
} from "@/lib/apiUtils";
import { defaultBureau } from "@/lib/bureau";

const loginSchema = z.strictObject({
  userId: z.number().int().positive(),
});

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const { userId } = parseWith(loginSchema, body);
    const user = defaultBureau.getUser(userId);
    if (!user) {
      throw new HttpError(404, "USER_NOT_FOUND", "Demo profile not found.");
    }
    const response = NextResponse.json({ ok: true, user });
    attachSessionCookies(response, { userId: user.id, consentAt: null, doneActions: [] });
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}
