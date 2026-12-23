import type { CreditReport } from "@creditcoach/shared";
import { buildScoreHistory, recentMonths } from "../services/history";
import { scoreReport } from "../services/scoreEngine";
import type { Db } from "./database";

export interface SeedProfile {
  name: string;
  description: string;
  report: CreditReport;
}

export const SEED_PROFILES: SeedProfile[] = [
  {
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
 * Seeds the demo profiles only when the users table is empty.
 * Returns true when seeding ran.
 */
export function seedIfEmpty(db: Db, now: Date = new Date()): boolean {
  const row = db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number };
  if (row.count > 0) return false;

  const months = recentMonths(now);
  const insertUser = db.prepare("INSERT INTO users (id, name, description) VALUES (?, ?, ?)");
  const insertReport = db.prepare(`
    INSERT INTO reports (
      user_id, late_payments_24m, card_limit, card_balance, avg_age_months,
      has_secured, has_unsecured, enquiries_6m
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertHistory = db.prepare(
    "INSERT INTO score_history (user_id, month, score) VALUES (?, ?, ?)",
  );

  const seedAll = db.transaction(() => {
    SEED_PROFILES.forEach((profile, index) => {
      const userId = index + 1;
      const report = profile.report;
      insertUser.run(userId, profile.name, profile.description);
      insertReport.run(
        userId,
        report.latePayments24m,
        report.cardLimit,
        report.cardBalance,
        report.avgAgeMonths,
        report.hasSecured ? 1 : 0,
        report.hasUnsecured ? 1 : 0,
        report.enquiries6m,
      );
      const { score } = scoreReport(report);
      for (const point of buildScoreHistory(score, months, index)) {
        insertHistory.run(userId, point.month, point.score);
      }
    });
  });

  seedAll();
  return true;
}
