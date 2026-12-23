import type { CreditReport, DemoUser, HistoryPoint } from "./types";
import { buildScoreHistory, recentMonths } from "./history";
import { scoreReport } from "./scoreEngine";

export interface SeedProfile {
  id: number;
  name: string;
  description: string;
  report: CreditReport;
}

export const SEED_PROFILES: SeedProfile[] = [
  {
    id: 1,
    name: "Asha, high card use",
    description: "Uses most of her card limit and has one late payment on record.",
    report: {
      latePayments24m: 1,
      cardLimit: 100_000,
      cardBalance: 68_000,
      avgAgeMonths: 60,
      hasSecured: false,
      hasUnsecured: true,
      enquiries6m: 1,
    },
  },
  {
    id: 2,
    name: "Ravi, missed payments",
    description: "Has missed a few payments and applied for new credit recently.",
    report: {
      latePayments24m: 3,
      cardLimit: 50_000,
      cardBalance: 20_000,
      avgAgeMonths: 36,
      hasSecured: true,
      hasUnsecured: true,
      enquiries6m: 3,
    },
  },
  {
    id: 3,
    name: "Meera, short history",
    description: "Has a short credit history and is still building her score.",
    report: {
      latePayments24m: 0,
      cardLimit: 40_000,
      cardBalance: 6_000,
      avgAgeMonths: 8,
      hasSecured: false,
      hasUnsecured: true,
      enquiries6m: 2,
    },
  },
];

/**
 * Source of a user's credit report. A real bureau integration could replace
 * MockBureau without changing the score engine or API routes.
 */
export interface BureauProvider {
  getDemoUsers(): DemoUser[];
  getUser(userId: number): DemoUser | null;
  getReport(userId: number): CreditReport | null;
  getHistory(userId: number, now?: Date): HistoryPoint[];
}

export class MockBureau implements BureauProvider {
  getDemoUsers(): DemoUser[] {
    return SEED_PROFILES.map(({ id, name, description }) => ({ id, name, description }));
  }

  getUser(userId: number): DemoUser | null {
    const profile = SEED_PROFILES.find((p) => p.id === userId);
    if (!profile) return null;
    return { id: profile.id, name: profile.name, description: profile.description };
  }

  getReport(userId: number): CreditReport | null {
    const profile = SEED_PROFILES.find((p) => p.id === userId);
    return profile ? { ...profile.report } : null;
  }

  getHistory(userId: number, now: Date = new Date()): HistoryPoint[] {
    const index = SEED_PROFILES.findIndex((p) => p.id === userId);
    if (index === -1) return [];
    const { score } = scoreReport(SEED_PROFILES[index].report);
    return buildScoreHistory(score, recentMonths(now), index);
  }
}

export const defaultBureau = new MockBureau();
