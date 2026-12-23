import { describe, expect, it } from "vitest";
import { openDatabase } from "./database";
import { seedIfEmpty, SEED_PROFILES } from "./seed";

const FIXED_NOW = new Date("2026-12-23T10:00:00Z");

describe("seedIfEmpty", () => {
  it("seeds three profiles once and skips if users already exist", () => {
    const db = openDatabase(":memory:");
    try {
      expect(SEED_PROFILES).toHaveLength(3);
      expect(seedIfEmpty(db, FIXED_NOW)).toBe(true);
      expect(seedIfEmpty(db, FIXED_NOW)).toBe(false);

      const count = (table: string) =>
        (db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number }).count;

      expect(count("users")).toBe(3);
      expect(count("reports")).toBe(3);
      expect(count("score_history")).toBe(18);
      expect(count("consents")).toBe(0);
      expect(count("completed_actions")).toBe(0);

      const lastScores = db
        .prepare(
          "SELECT user_id, score FROM score_history WHERE month = '2026-12' ORDER BY user_id",
        )
        .all() as Array<{ user_id: number; score: number }>;
      expect(lastScores).toEqual([
        { user_id: 1, score: 672 },
        { user_id: 2, score: 592 },
        { user_id: 3, score: 756 },
      ]);
    } finally {
      db.close();
    }
  });

  it("creates the documented tables", () => {
    const db = openDatabase(":memory:");
    try {
      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
        .all() as Array<{ name: string }>;
      expect(tables.map((t) => t.name)).toEqual([
        "completed_actions",
        "consents",
        "reports",
        "score_history",
        "users",
      ]);
    } finally {
      db.close();
    }
  });
});
