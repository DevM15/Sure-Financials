import { describe, expect, it } from "vitest";
import type { CreditReport } from "@creditcoach/shared";
import {
  ageSubscore,
  bandForScore,
  enquiriesSubscore,
  factorStatus,
  MAX_SCORE,
  MIN_SCORE,
  mixSubscore,
  paymentsSubscore,
  scoreReport,
  utilisationSubscore,
  WEIGHTS,
} from "./scoreEngine";

const asha: CreditReport = {
  latePayments24m: 1,
  cardLimit: 100_000,
  cardBalance: 68_000,
  avgAgeMonths: 60,
  hasSecured: false,
  hasUnsecured: true,
  enquiries6m: 1,
};

const ravi: CreditReport = {
  latePayments24m: 3,
  cardLimit: 50_000,
  cardBalance: 20_000,
  avgAgeMonths: 36,
  hasSecured: true,
  hasUnsecured: true,
  enquiries6m: 3,
};

const meera: CreditReport = {
  latePayments24m: 0,
  cardLimit: 40_000,
  cardBalance: 6_000,
  avgAgeMonths: 8,
  hasSecured: false,
  hasUnsecured: true,
  enquiries6m: 2,
};

describe("seed profile scores", () => {
  it("scores Asha at 672", () => {
    expect(scoreReport(asha).score).toBe(672);
  });

  it("scores Ravi at 592", () => {
    expect(scoreReport(ravi).score).toBe(592);
  });

  it("scores Meera at 756", () => {
    expect(scoreReport(meera).score).toBe(756);
  });

  it("scores Asha with card balance 30000 at 771", () => {
    expect(scoreReport({ ...asha, cardBalance: 30_000 }).score).toBe(771);
  });
});

describe("utilisation subscore boundaries", () => {
  const cases: Array<[number, number]> = [
    [0, 1],
    [10, 1], // r = 0.10 -> 1
    [11, 0.9], // just above 0.10
    [30, 0.9], // r = 0.30 -> 0.9
    [31, 0.65], // just above 0.30
    [50, 0.65], // r = 0.50 -> 0.65
    [51, 0.35], // just above 0.50
    [75, 0.35], // r = 0.75 -> 0.35
    [76, 0.1], // just above 0.75
    [100, 0.1],
  ];

  it.each(cases)("balance %i of limit 100 gives %s", (balance, expected) => {
    expect(utilisationSubscore(balance, 100)).toBe(expected);
  });

  it("gives 0.5 when there is no card limit", () => {
    expect(utilisationSubscore(0, 0)).toBe(0.5);
    expect(utilisationSubscore(5_000, 0)).toBe(0.5);
  });

  it("works with larger limits", () => {
    expect(utilisationSubscore(30_000, 100_000)).toBe(0.9);
    expect(utilisationSubscore(68_000, 100_000)).toBe(0.35);
  });
});

describe("enquiries subscore boundaries", () => {
  const cases: Array<[number, number]> = [
    [0, 1],
    [1, 0.85],
    [2, 0.65],
    [3, 0.4],
    [4, 0.2],
    [5, 0.2],
    [12, 0.2],
  ];

  it.each(cases)("%i enquiries gives %s", (count, expected) => {
    expect(enquiriesSubscore(count)).toBe(expected);
  });
});

describe("other subscores", () => {
  it("handles payments boundaries", () => {
    expect(paymentsSubscore(0)).toBe(1);
    expect(paymentsSubscore(1)).toBe(0.75);
    expect(paymentsSubscore(2)).toBe(0.5);
    expect(paymentsSubscore(3)).toBe(0.25);
    expect(paymentsSubscore(4)).toBe(0);
    expect(paymentsSubscore(6)).toBe(0);
  });

  it("caps account age at 84 months", () => {
    expect(ageSubscore(0)).toBe(0);
    expect(ageSubscore(42)).toBe(0.5);
    expect(ageSubscore(84)).toBe(1);
    expect(ageSubscore(240)).toBe(1);
  });

  it("scores credit mix", () => {
    expect(mixSubscore(true, true)).toBe(1);
    expect(mixSubscore(true, false)).toBe(0.6);
    expect(mixSubscore(false, true)).toBe(0.6);
    expect(mixSubscore(false, false)).toBe(0.3);
  });
});

describe("bands and factor status", () => {
  it("maps score bands at every boundary", () => {
    expect(bandForScore(300)).toBe("Poor");
    expect(bandForScore(549)).toBe("Poor");
    expect(bandForScore(550)).toBe("Needs work");
    expect(bandForScore(649)).toBe("Needs work");
    expect(bandForScore(650)).toBe("Fair");
    expect(bandForScore(749)).toBe("Fair");
    expect(bandForScore(750)).toBe("Good");
    expect(bandForScore(900)).toBe("Good");
  });

  it("maps factor status at every boundary", () => {
    expect(factorStatus(1)).toBe("good");
    expect(factorStatus(0.85)).toBe("good");
    expect(factorStatus(0.849)).toBe("okay");
    expect(factorStatus(0.6)).toBe("okay");
    expect(factorStatus(0.599)).toBe("needs_attention");
    expect(factorStatus(0)).toBe("needs_attention");
  });
});

describe("score bounds and factors", () => {
  it("keeps scores inside 300-900 for a wide range of reports", () => {
    const balances: Array<[number, number]> = [
      [0, 0],
      [0, 5_000],
      [1_000, 0],
      [1_000, 1_000],
      [100_000, 68_000],
      [100_000, 200_000],
    ];
    let checked = 0;
    for (const latePayments24m of [0, 1, 2, 3, 4, 6, 12]) {
      for (const enquiries6m of [0, 1, 2, 3, 4, 6, 12]) {
        for (const [cardLimit, cardBalance] of balances) {
          for (const avgAgeMonths of [0, 8, 84, 240]) {
            for (const [hasSecured, hasUnsecured] of [
              [false, false],
              [true, false],
              [false, true],
              [true, true],
            ]) {
              const { score } = scoreReport({
                latePayments24m,
                enquiries6m,
                cardLimit,
                cardBalance,
                avgAgeMonths,
                hasSecured,
                hasUnsecured,
              });
              expect(Number.isInteger(score)).toBe(true);
              expect(score).toBeGreaterThanOrEqual(MIN_SCORE);
              expect(score).toBeLessThanOrEqual(MAX_SCORE);
              checked++;
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it("reaches 900 for a perfect report", () => {
    const result = scoreReport({
      latePayments24m: 0,
      cardLimit: 100_000,
      cardBalance: 0,
      avgAgeMonths: 120,
      hasSecured: true,
      hasUnsecured: true,
      enquiries6m: 0,
    });
    expect(result.score).toBe(900);
    expect(result.band).toBe("Good");
    expect(result.factors.every((f) => f.status === "good")).toBe(true);
  });

  it("returns the five factors in order with weights summing to 1", () => {
    const result = scoreReport(asha);
    expect(result.factors.map((f) => f.id)).toEqual([
      "payments",
      "utilisation",
      "age",
      "mix",
      "enquiries",
    ]);
    const total = result.factors.reduce((sum, f) => sum + f.weight, 0);
    expect(total).toBeCloseTo(1, 10);
    expect(Object.values(WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    for (const factor of result.factors) {
      expect(factor.status).toBe(factorStatus(factor.subscore));
      expect(factor.reason.length).toBeGreaterThan(0);
    }
  });

  it("reports Asha's statuses and plain-language reasons", () => {
    const { factors } = scoreReport(asha);
    const byId = Object.fromEntries(factors.map((f) => [f.id, f]));
    expect(byId.payments.status).toBe("okay");
    expect(byId.payments.reason).toBe("1 late payment in the last 24 months.");
    expect(byId.utilisation.status).toBe("needs_attention");
    expect(byId.utilisation.reason).toContain("68%");
    expect(byId.utilisation.reason).toContain("Rs 68,000 of Rs 1,00,000");
    expect(byId.age.status).toBe("okay");
    expect(byId.age.reason).toContain("5 years");
    expect(byId.mix.status).toBe("okay");
    expect(byId.mix.reason).toBe("You have only unsecured credit on record.");
    expect(byId.enquiries.status).toBe("good");
    expect(byId.enquiries.reason).toBe("1 new credit enquiry in the last 6 months.");
  });

  it("pluralises enquiry reasons and reports no-enquiry months", () => {
    const meeraFactors = Object.fromEntries(scoreReport(meera).factors.map((f) => [f.id, f]));
    expect(meeraFactors.enquiries.reason).toBe("2 new credit enquiries in the last 6 months.");
    const clean = scoreReport({ ...meera, latePayments24m: 0, enquiries6m: 0 });
    const cleanFactors = Object.fromEntries(clean.factors.map((f) => [f.id, f]));
    expect(cleanFactors.enquiries.reason).toBe("No new credit enquiries in the last 6 months.");
    expect(cleanFactors.payments.reason).toBe("No late payments in the last 24 months.");
  });

  it("explains a zero card limit neutrally", () => {
    const { factors } = scoreReport({ ...meera, cardLimit: 0, cardBalance: 0 });
    const utilisation = factors.find((f) => f.id === "utilisation")!;
    expect(utilisation.subscore).toBe(0.5);
    expect(utilisation.status).toBe("needs_attention");
    expect(utilisation.reason).toContain("neutral");
  });
});
