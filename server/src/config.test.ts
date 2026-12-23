import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig, PROJECT_ROOT } from "./config";

describe("loadConfig", () => {
  it("refuses to start in production without a strong secret", () => {
    expect(() => loadConfig({ NODE_ENV: "production" })).toThrow(/SESSION_SECRET/);
    expect(() => loadConfig({ NODE_ENV: "production", SESSION_SECRET: "short" })).toThrow(
      /SESSION_SECRET/,
    );

    const config = loadConfig({
      NODE_ENV: "production",
      SESSION_SECRET: "a".repeat(32),
      PORT: "8080",
    });
    expect(config.isProduction).toBe(true);
    expect(config.port).toBe(8080);
    expect(config.sessionSecret).toBe("a".repeat(32));
  });

  it("uses local defaults outside production", () => {
    const config = loadConfig({});
    expect(config.isProduction).toBe(false);
    expect(config.port).toBe(3001);
    expect(config.sessionSecret.length).toBeGreaterThan(0);
    expect(config.databasePath).toBe(path.join(PROJECT_ROOT, "data", "creditcoach.sqlite"));
  });

  it("resolves relative database paths from the repo root and keeps :memory:", () => {
    expect(loadConfig({ DATABASE_PATH: "./tmp/test.sqlite" }).databasePath).toBe(
      path.join(PROJECT_ROOT, "tmp", "test.sqlite"),
    );
    expect(loadConfig({ DATABASE_PATH: ":memory:" }).databasePath).toBe(":memory:");
  });

  it("rejects invalid ports", () => {
    expect(() => loadConfig({ PORT: "abc" })).toThrow(/PORT/);
    expect(() => loadConfig({ PORT: "0" })).toThrow(/PORT/);
    expect(() => loadConfig({ PORT: "70000" })).toThrow(/PORT/);
  });
});
