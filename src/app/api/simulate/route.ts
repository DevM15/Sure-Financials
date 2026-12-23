import { NextResponse } from "next/server";
import { z } from "zod";
import type { CreditReport, SimulateResponse } from "@/lib/types";
import {
  handleRouteError,
  HttpError,
  parseJsonBody,
  parseWith,
  requireAuth,
  requireConsent,
} from "@/lib/apiUtils";
import { defaultBureau } from "@/lib/bureau";
import { scoreReport } from "@/lib/scoreEngine";

const simulateSchema = z.strictObject({
  cardBalance: z.number().int().min(0).optional(),
  latePayments: z.number().int().min(0).max(6).optional(),
  enquiries: z.number().int().min(0).max(6).optional(),
});

export async function POST(request: Request) {
  try {
    const session = requireAuth(request);
    requireConsent(session);

    const report = defaultBureau.getReport(session.userId);
    if (!report) {
      throw new HttpError(404, "REPORT_NOT_FOUND", "No credit report found for this profile.");
    }

    const body = await parseJsonBody(request, true);
    const input = parseWith(simulateSchema, body);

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
    const response: SimulateResponse = { score, delta: score - scoreReport(report).score };
    return NextResponse.json(response);
  } catch (err) {
    return handleRouteError(err);
  }
}
