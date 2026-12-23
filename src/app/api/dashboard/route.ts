import { NextResponse } from "next/server";
import type { ActionItem, DashboardResponse } from "@/lib/types";
import { handleRouteError, HttpError, requireAuth, requireConsent } from "@/lib/apiUtils";
import { defaultBureau } from "@/lib/bureau";
import { buildRecommendations } from "@/lib/recommendations";
import { scoreReport } from "@/lib/scoreEngine";

export async function GET(request: Request) {
  try {
    const session = requireAuth(request);
    requireConsent(session);

    const user = defaultBureau.getUser(session.userId);
    const report = defaultBureau.getReport(session.userId);
    if (!user || !report) {
      throw new HttpError(404, "REPORT_NOT_FOUND", "No credit report found for this profile.");
    }

    const result = scoreReport(report);
    const history = defaultBureau.getHistory(session.userId);
    const doneIds = new Set(session.doneActions);
    const actions: ActionItem[] = buildRecommendations(report).map((action) => ({
      ...action,
      done: doneIds.has(action.id),
    }));

    const body: DashboardResponse = {
      user,
      score: result.score,
      band: result.band,
      factors: result.factors,
      history,
      actions,
      simulator: {
        cardLimit: report.cardLimit,
        cardBalance: report.cardBalance,
        latePayments: report.latePayments24m,
        enquiries: report.enquiries6m,
      },
    };
    return NextResponse.json(body);
  } catch (err) {
    return handleRouteError(err);
  }
}
