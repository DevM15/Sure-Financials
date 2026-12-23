import { describe, expect, it } from "vitest";
import { buildScoreHistory, recentMonths } from "./history";

describe("recentMonths", () => {
  it("returns the last six months, oldest first, including the current one", () => {
    expect(recentMonths(new Date("2026-12-23T10:00:00Z"))).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
  });

  it("crosses a year boundary", () => {
    expect(recentMonths(new Date("2026-02-15T00:00:00Z"))).toEqual([
      "2025-09",
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
  });
});

describe("buildScoreHistory", () => {
  it("ends at the computed score and varies gently for every profile", () => {
    for (const [index, finalScore] of [
      [0, 672],
      [1, 592],
      [2, 756],
    ] as const) {
      const history = buildScoreHistory(finalScore, recentMonths(new Date("2026-12-23Z")), index);
      expect(history).toHaveLength(6);
      expect(history[history.length - 1].score).toBe(finalScore);
      for (let i = 0; i < history.length; i++) {
        expect(history[i].score).toBeGreaterThanOrEqual(300);
        expect(history[i].score).toBeLessThanOrEqual(900);
        if (i > 0) {
          expect(Math.abs(history[i].score - history[i - 1].score)).toBeLessThanOrEqual(15);
        }
      }
    }
  });

  it("clamps earlier months to the 300-900 scale", () => {
    const months = recentMonths(new Date("2026-12-23Z"));
    const low = buildScoreHistory(300, months, 1);
    expect(low.every((p) => p.score === 300)).toBe(true);
    expect(low[5].score).toBe(300);

    const high = buildScoreHistory(900, months, 0);
    expect(high.every((p) => p.score <= 900)).toBe(true);
    expect(high[5].score).toBe(900);
  });

  it("requires exactly six months", () => {
    expect(() => buildScoreHistory(672, ["2026-12"], 0)).toThrow();
  });
});
