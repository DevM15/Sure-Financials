const rupees = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** Formats integer rupees as "Rs 68,000" using Indian digit grouping. */
export function formatRupees(amount: number): string {
  return `Rs ${rupees.format(Math.round(amount))}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Turns "2026-07" into "Jul 2026". */
export function formatMonth(month: string): string {
  const [year, monthIndex] = month.split("-").map(Number);
  if (!year || !monthIndex || monthIndex < 1 || monthIndex > 12) return month;
  return `${MONTHS[monthIndex - 1]} ${year}`;
}

/** Turns "2026-07" into "Jul". */
export function formatMonthShort(month: string): string {
  const [, monthIndex] = month.split("-").map(Number);
  if (!monthIndex || monthIndex < 1 || monthIndex > 12) return month;
  return MONTHS[monthIndex - 1];
}

export function formatSignedDelta(delta: number): string {
  if (delta === 0) return "No change";
  return delta > 0 ? `+${delta} points` : `-${Math.abs(delta)} points`;
}

/** E.g. "21 points" with singular handling. */
export function formatPoints(points: number): string {
  return `${points} ${points === 1 ? "point" : "points"}`;
}
