import path from "node:path";
import dotenv from "dotenv";

export const PROJECT_ROOT = path.resolve(__dirname, "../..");

dotenv.config({ path: path.join(PROJECT_ROOT, ".env"), quiet: true });

export interface AppConfig {
  projectRoot: string;
  port: number;
  sessionSecret: string;
  isProduction: boolean;
  databasePath: string;
}

const DEV_FALLBACK_SECRET = "creditcoach-local-dev-secret-not-for-production";

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const isProduction = env.NODE_ENV === "production";
  const secret = env.SESSION_SECRET?.trim();

  if (isProduction && (!secret || secret.length < 16)) {
    throw new Error(
      "SESSION_SECRET must be set to a random string of at least 16 characters in production.",
    );
  }

  const port = env.PORT === undefined || env.PORT === "" ? 3001 : Number(env.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`Invalid PORT value: ${String(env.PORT)}`);
  }

  const rawDatabasePath = env.DATABASE_PATH?.trim() || "./data/creditcoach.sqlite";
  const databasePath =
    rawDatabasePath === ":memory:" ? rawDatabasePath : path.resolve(PROJECT_ROOT, rawDatabasePath);

  return {
    projectRoot: PROJECT_ROOT,
    port,
    sessionSecret: secret || DEV_FALLBACK_SECRET,
    isProduction,
    databasePath,
  };
}
