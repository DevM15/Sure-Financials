import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

export type Db = Database.Database;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  late_payments_24m INTEGER NOT NULL,
  card_limit INTEGER NOT NULL,
  card_balance INTEGER NOT NULL,
  avg_age_months INTEGER NOT NULL,
  has_secured INTEGER NOT NULL CHECK (has_secured IN (0, 1)),
  has_unsecured INTEGER NOT NULL CHECK (has_unsecured IN (0, 1)),
  enquiries_6m INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS score_history (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  score INTEGER NOT NULL,
  PRIMARY KEY (user_id, month)
);

CREATE TABLE IF NOT EXISTS consents (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  accepted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS completed_actions (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action_id TEXT NOT NULL,
  completed_at TEXT NOT NULL,
  PRIMARY KEY (user_id, action_id)
);
`;

export function openDatabase(filename: string): Db {
  if (filename !== ":memory:") {
    fs.mkdirSync(path.dirname(filename), { recursive: true });
  }
  const db = new Database(filename);
  db.pragma("foreign_keys = ON");
  if (filename !== ":memory:") db.pragma("journal_mode = WAL");
  db.exec(SCHEMA);
  return db;
}
