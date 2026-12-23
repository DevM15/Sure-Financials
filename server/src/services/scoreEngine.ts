import type {
  CreditReport,
  FactorId,
  FactorStatus,
  ScoreBand,
  ScoreFactor,
  ScoreResult,
} from "@creditcoach/shared";
import { formatRupees } from "./format";

export const MIN_SCORE = 300;
export const MAX_SCORE = 900;

/** Our own assumed weights. They sum to 1 and are not an industry standard. */
export const WEIGHTS: Record<FactorId, number> = {
  payments: 0.35,
  utilisation: 0.3,
  age: 0.15,
  mix: 0.1,
  enquiries: 0.1,
};

export function paymentsSubscore(latePayments24m: number): number {
  return Math.min(1, Math.max(0, 1 - 0.25 * latePayments24m));
}

export function utilisationSubscore(cardBalance: number, cardLimit: number): number {
  if (cardLimit <= 0) return 0.5;
  const r = cardBalance / cardLimit;
  if (r <= 0.1) return 1;
  if (r <= 0.3) return 0.9;
  if (r <= 0.5) return 0.65;
  if (r <= 0.75) return 0.35;
  return 0.1;
}

export function ageSubscore(avgAgeMonths: number): number {
  return Math.min(1, Math.max(0, avgAgeMonths / 84));
}

export function mixSubscore(hasSecured: boolean, hasUnsecured: boolean): number {
  if (hasSecured && hasUnsecured) return 1;
  if (hasSecured || hasUnsecured) return 0.6;
  return 0.3;
}

export function enquiriesSubscore(enquiries6m: number): number {
  if (enquiries6m <= 0) return 1;
  if (enquiries6m === 1) return 0.85;
  if (enquiries6m === 2) return 0.65;
  if (enquiries6m === 3) return 0.4;
  return 0.2;
}

export function bandForScore(score: number): ScoreBand {
  if (score < 550) return "Poor";
  if (score < 650) return "Needs work";
  if (score < 750) return "Fair";
  return "Good";
}

export function factorStatus(subscore: number): FactorStatus {
  if (subscore >= 0.85) return "good";
  if (subscore >= 0.6) return "okay";
  return "needs_attention";
}

function formatDuration(months: number): string {
  if (months < 12) return `${months} ${months === 1 ? "month" : "months"}`;
  const years = months / 12;
  const rounded = Number.isInteger(years) ? String(years) : years.toFixed(1);
  return `${rounded} ${years === 1 ? "year" : "years"}`;
}

function paymentsReason(latePayments24m: number): string {
  if (latePayments24m <= 0) return "No late payments in the last 24 months.";
  return `${latePayments24m} late ${latePayments24m === 1 ? "payment" : "payments"} in the last 24 months.`;
}

function utilisationReason(cardBalance: number, cardLimit: number): string {
  if (cardLimit <= 0) return "No card limit is recorded, so card use gets a neutral score.";
  const pct = Math.round((cardBalance / cardLimit) * 100);
  return `Using ${pct}% of your card limit (${formatRupees(cardBalance)} of ${formatRupees(cardLimit)}). Staying at or below 30% is best.`;
}

function mixReason(hasSecured: boolean, hasUnsecured: boolean): string {
  if (hasSecured && hasUnsecured) return "You have both secured and unsecured credit.";
  if (hasSecured) return "You have only secured credit on record.";
  if (hasUnsecured) return "You have only unsecured credit on record.";
  return "No secured or unsecured credit is on record.";
}

function enquiriesReason(enquiries6m: number): string {
  if (enquiries6m <= 0) return "No new credit enquiries in the last 6 months.";
  return `${enquiries6m} new credit ${enquiries6m === 1 ? "enquiry" : "enquiries"} in the last 6 months.`;
}

export function scoreReport(report: CreditReport): ScoreResult {
  const subscores: Record<FactorId, number> = {
    payments: paymentsSubscore(report.latePayments24m),
    utilisation: utilisationSubscore(report.cardBalance, report.cardLimit),
    age: ageSubscore(report.avgAgeMonths),
    mix: mixSubscore(report.hasSecured, report.hasUnsecured),
    enquiries: enquiriesSubscore(report.enquiries6m),
  };

  const weighted = (Object.keys(WEIGHTS) as FactorId[]).reduce(
    (sum, id) => sum + WEIGHTS[id] * subscores[id],
    0,
  );
  const score = Math.round(MIN_SCORE + (MAX_SCORE - MIN_SCORE) * weighted);

  const definitions: Array<{ id: FactorId; label: string; reason: string }> = [
    { id: "payments", label: "Payment history", reason: paymentsReason(report.latePayments24m) },
    {
      id: "utilisation",
      label: "Credit utilisation",
      reason: utilisationReason(report.cardBalance, report.cardLimit),
    },
    {
      id: "age",
      label: "Account age",
      reason: `Your average account age is ${formatDuration(report.avgAgeMonths)}. A longer history helps your score.`,
    },
    { id: "mix", label: "Credit mix", reason: mixReason(report.hasSecured, report.hasUnsecured) },
    {
      id: "enquiries",
      label: "New enquiries",
      reason: enquiriesReason(report.enquiries6m),
    },
  ];

  const factors: ScoreFactor[] = definitions.map(({ id, label, reason }) => ({
    id,
    label,
    status: factorStatus(subscores[id]),
    subscore: subscores[id],
    weight: WEIGHTS[id],
    reason,
  }));

  return { score, band: bandForScore(score), factors };
}
