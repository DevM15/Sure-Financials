import type { ActionId, CreditReport, Effort } from "@creditcoach/shared";
import { formatRupees } from "./format";
import { scoreReport } from "./scoreEngine";

export interface Recommendation {
  id: ActionId;
  title: string;
  description: string;
  estimatedGain: number | null;
  effort: Effort;
}

export const ACTION_IDS: readonly ActionId[] = ["pay-down", "pause-credit", "on-time", "keep-old"];

export function isActionId(value: string): value is ActionId {
  return (ACTION_IDS as readonly string[]).includes(value);
}

const effortRank: Record<Effort, number> = { low: 0, medium: 1 };

/**
 * Builds the ranked action list. The first three are point-bearing actions
 * (only when the estimated gain is positive), sorted by gain then lower
 * effort. "keep-old" always comes last with no point estimate.
 */
export function buildRecommendations(report: CreditReport): Recommendation[] {
  const current = scoreReport(report).score;
  const actions: Recommendation[] = [];

  if (report.cardLimit > 0 && report.cardBalance / report.cardLimit > 0.3) {
    const targetBalance = Math.floor((3 * report.cardLimit) / 10);
    const payAmount = report.cardBalance - targetBalance;
    const gain = scoreReport({ ...report, cardBalance: targetBalance }).score - current;
    if (gain > 0) {
      actions.push({
        id: "pay-down",
        title: "Pay down your card balance",
        description: `Pay ${formatRupees(payAmount)} to bring card use to 30%.`,
        estimatedGain: gain,
        effort: "medium",
      });
    }
  }

  if (report.enquiries6m > 0) {
    const gain = scoreReport({ ...report, enquiries6m: 0 }).score - current;
    if (gain > 0) {
      actions.push({
        id: "pause-credit",
        title: "Pause new credit applications",
        description: "Avoid new credit applications for 6 months.",
        estimatedGain: gain,
        effort: "low",
      });
    }
  }

  if (report.latePayments24m > 0) {
    const gain =
      scoreReport({ ...report, latePayments24m: report.latePayments24m - 1 }).score - current;
    if (gain > 0) {
      actions.push({
        id: "on-time",
        title: "Pay every bill on time; turn on autopay",
        description:
          "On-time payments help the most, but it takes months for a late payment to age off your report.",
        estimatedGain: gain,
        effort: "low",
      });
    }
  }

  actions.sort(
    (a, b) =>
      (b.estimatedGain ?? 0) - (a.estimatedGain ?? 0) ||
      effortRank[a.effort] - effortRank[b.effort],
  );

  actions.push({
    id: "keep-old",
    title: "Keep your oldest account open",
    description:
      "Closing your oldest account can shorten your credit history. Keep it open even if you rarely use it.",
    estimatedGain: null,
    effort: "low",
  });

  return actions;
}
