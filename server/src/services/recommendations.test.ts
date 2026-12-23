import { describe, expect, it } from "vitest";
import type { CreditReport } from "@creditcoach/shared";
import { ACTION_IDS, buildRecommendations, isActionId } from "./recommendations";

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

describe("ranked recommendations", () => {
  it("ranks Asha's actions by gain, then lists keep-old last", () => {
    const actions = buildRecommendations(asha);
    expect(actions.map((a) => a.id)).toEqual(["pay-down", "on-time", "pause-credit", "keep-old"]);
    expect(actions.map((a) => a.estimatedGain)).toEqual([99, 52, 9, null]);
    expect(actions[0].description).toBe("Pay Rs 38,000 to bring card use to 30%.");
    expect(actions[0].effort).toBe("medium");
    expect(actions[1].effort).toBe("low");
  });

  it("ranks Ravi's actions by gain", () => {
    const actions = buildRecommendations(ravi);
    expect(actions.map((a) => a.id)).toEqual(["on-time", "pay-down", "pause-credit", "keep-old"]);
    expect(actions.map((a) => a.estimatedGain)).toEqual([53, 45, 36, null]);
    expect(actions[1].description).toBe("Pay Rs 5,000 to bring card use to 30%.");
  });

  it("ranks Meera's actions with no pay-down and no on-time", () => {
    const actions = buildRecommendations(meera);
    expect(actions.map((a) => a.id)).toEqual(["pause-credit", "keep-old"]);
    expect(actions[0].estimatedGain).toBe(21);
    expect(actions[0].description).toBe("Avoid new credit applications for 6 months.");
  });

  it("always lists keep-old last with no point estimate", () => {
    for (const report of [asha, ravi, meera]) {
      const actions = buildRecommendations(report);
      const last = actions[actions.length - 1];
      expect(last.id).toBe("keep-old");
      expect(last.title).toBe("Keep your oldest account open");
      expect(last.estimatedGain).toBeNull();
      expect(actions.filter((a) => a.id === "keep-old")).toHaveLength(1);
    }
  });

  it("drops zero or negative gains, never lists them", () => {
    for (const report of [asha, ravi, meera]) {
      for (const action of buildRecommendations(report)) {
        if (action.id === "keep-old") {
          expect(action.estimatedGain).toBeNull();
        } else {
          expect(action.estimatedGain).toBeGreaterThan(0);
        }
      }
    }
  });

  it("treats exactly 30% utilisation as no pay-down, and 30.001% as needing one", () => {
    expect(buildRecommendations({ ...asha, cardBalance: 30_000 }).map((a) => a.id)).not.toContain(
      "pay-down",
    );
    const above = buildRecommendations({ ...asha, cardBalance: 30_001 }).find(
      (a) => a.id === "pay-down",
    );
    expect(above).toBeDefined();
    expect(above!.description).toBe("Pay Rs 1 to bring card use to 30%.");
    expect(above!.estimatedGain).toBeGreaterThan(0);
  });

  it("does not offer pay-down when there is no card limit", () => {
    const actions = buildRecommendations({ ...asha, cardLimit: 0, cardBalance: 5_000 });
    expect(actions.map((a) => a.id)).not.toContain("pay-down");
  });

  it("tells the user that on-time payments take months", () => {
    const onTime = buildRecommendations(ravi).find((a) => a.id === "on-time")!;
    expect(onTime.title).toBe("Pay every bill on time; turn on autopay");
    expect(onTime.description.toLowerCase()).toContain("months");
  });

  it("never suggests taking a new loan or borrowing to improve credit mix", () => {
    for (const report of [asha, ravi, meera]) {
      const text = buildRecommendations(report)
        .map((a) => `${a.title} ${a.description}`)
        .join(" ");
      expect(text).not.toMatch(/\bloan\b|\bborrow\b/i);
    }
  });

  it("recognises only the four known action ids", () => {
    expect(ACTION_IDS).toEqual(["pay-down", "pause-credit", "on-time", "keep-old"]);
    for (const id of ACTION_IDS) expect(isActionId(id)).toBe(true);
    expect(isActionId("take-loan")).toBe(false);
    expect(isActionId("")).toBe(false);
  });
});
