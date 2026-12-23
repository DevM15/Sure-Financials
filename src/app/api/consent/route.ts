import { NextResponse } from "next/server";
import { attachSessionCookies, handleRouteError, requireAuth } from "@/lib/apiUtils";

export async function POST(request: Request) {
  try {
    const session = requireAuth(request);
    const acceptedAt = session.consentAt ?? new Date().toISOString();
    const response = NextResponse.json({ acceptedAt });
    attachSessionCookies(response, { ...session, consentAt: acceptedAt });
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}
