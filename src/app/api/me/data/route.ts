import { NextResponse } from "next/server";
import { clearSessionCookies, handleRouteError, requireAuth } from "@/lib/apiUtils";

export async function DELETE(request: Request) {
  try {
    requireAuth(request);
    const response = new NextResponse(null, { status: 204 });
    clearSessionCookies(response);
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}
