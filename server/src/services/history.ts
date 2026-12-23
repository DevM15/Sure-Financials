import type { HistoryPoint } from "@creditcoach/shared";

// Six months of gently varying scores, oldest first. The last offset is 0 so
// the final month always equals the computed score.
const TREND_OFFSETS: number[][] = [
  [-14, -9, -11, -6, -8, 0],
  [-18, -12, -15, -8, -10, 0],
  [-9, -5, -7, -3, -4, 0],
];

/** Returns the last `count` calendar months including `now`, as YYYY-MM, oldest first. */
export function recentMonths(now: Date, count = 6): string[] {
  const months: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    months.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return months;
}

export function buildScoreHistory(
  finalScore: number,
  months: string[],
  profileIndex: number,
): HistoryPoint[] {
  if (months.length !== 6) throw new Error("Score history needs exactly 6 months");
  const offsets = TREND_OFFSETS[profileIndex % TREND_OFFSETS.length];
  return months.map((month, i) => ({
    month,
    score: Math.min(900, Math.max(300, finalScore + offsets[i])),
  }));
}
