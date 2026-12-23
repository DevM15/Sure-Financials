import fs from "node:fs";
import path from "node:path";
import { createApp } from "./app";
import { loadConfig } from "./config";
import { openDatabase } from "./db/database";
import { seedIfEmpty } from "./db/seed";

const config = loadConfig();
const db = openDatabase(config.databasePath);
if (seedIfEmpty(db)) {
  console.log("Seeded demo profiles.");
}

const clientDir = path.join(config.projectRoot, "client", "dist");
const staticDir = fs.existsSync(path.join(clientDir, "index.html")) ? clientDir : undefined;
const app = createApp({
  db,
  sessionSecret: config.sessionSecret,
  isProduction: config.isProduction,
  staticDir,
});

const server = app.listen(config.port, () => {
  console.log(`CreditCoach listening on http://localhost:${config.port}`);
  if (staticDir) {
    console.log(`Serving the built client from ${staticDir}`);
  } else {
    console.log("Client build not found. Run `npm run dev` to use the Vite dev server.");
  }
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  });
}
