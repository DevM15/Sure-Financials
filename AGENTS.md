# Agent instructions

Build "CreditCoach", a web app that helps users improve their credit score. Deadline is hours away: finish a small, working product.

## Read first, in this order
1. docs/01-product.md
2. docs/02-architecture.md
3. docs/03-score-engine.md
4. docs/04-ui.md
5. docs/05-build-and-test.md
6. docs/06-deploy-and-submit.md

## Rules
- Work autonomously. If something is unspecified, pick the simplest option and record it under "Assumptions" in README.md. Do not stop to ask.
- Stack: TypeScript everywhere, React + Vite, Node + Express, SQLite (better-sqlite3), zod, Vitest, plain CSS or Tailwind. Use current stable versions and commit the lockfile.
- One repo: /client, /server, /shared (types). One deployable service: Express serves the built client.
- Follow the phases in 05. After each phase run typecheck, tests and build, fix failures, then commit.
- All data is fictional. Never call it a CIBIL or bureau score. Never collect PAN, Aadhaar or card numbers.
- No secrets in git. Provide .env.example.
- Do not add features beyond the docs.
- README.md must describe only what actually works. Never claim a test or feature that was not run.
