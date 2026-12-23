import type { CreditReport } from "@creditcoach/shared";
import type { Db } from "../db/database";

/**
 * Source of a user's credit report. A real bureau integration would implement
 * this interface; the demo uses the seeded rows in SQLite.
 */
export interface BureauProvider {
  getReport(userId: number): CreditReport | null;
}

interface ReportRow {
  late_payments_24m: number;
  card_limit: number;
  card_balance: number;
  avg_age_months: number;
  has_secured: number;
  has_unsecured: number;
  enquiries_6m: number;
}

export class MockBureau implements BureauProvider {
  constructor(private readonly db: Db) {}

  getReport(userId: number): CreditReport | null {
    const row = this.db
      .prepare(
        `SELECT late_payments_24m, card_limit, card_balance, avg_age_months,
                has_secured, has_unsecured, enquiries_6m
         FROM reports WHERE user_id = ?`,
      )
      .get(userId) as ReportRow | undefined;

    if (!row) return null;

    return {
      latePayments24m: row.late_payments_24m,
      cardLimit: row.card_limit,
      cardBalance: row.card_balance,
      avgAgeMonths: row.avg_age_months,
      hasSecured: row.has_secured === 1,
      hasUnsecured: row.has_unsecured === 1,
      enquiries6m: row.enquiries_6m,
    };
  }
}
