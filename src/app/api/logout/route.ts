import { NextResponse } from "next/server";
import { clearSessionCookies, handleRouteError, requireAuth } from "@/lib/apiUtils";

export async function POST(request: Request) {
  try {
    requireAuth(request);
    const response = NextResponse.json({ ok: true });
    clearSessionCookies(response);
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}
