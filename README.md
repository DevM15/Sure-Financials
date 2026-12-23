# CreditCoach

Understand your credit score, see what is hurting it and know what to do next.

> Demo project. All data is fictional. The score is an illustrative model with our own assumed
> weights, not a bureau score.

## Run locally

Requires Node.js 22 or newer.

    npm install
    cp .env.example .env
    npm run dev      # API on :3001, Vite client on :5173 (open http://localhost:5173)
    npm test         # Vitest (server engine, recommendations, database, API)
    npm run typecheck
    npm run build && npm start   # one Express service on http://localhost:3001

`npm start` serves the built client from `client/dist` and the API under `/api`. If no client build
exists, the API still starts and tells you to use the Vite dev server.

The committed `.npmrc` sets `ignore-scripts=true`. Installs therefore never compile native modules or
run dependency install scripts: better-sqlite3 loads its bundled prebuilt binary, and esbuild/Vite use
their platform binary packages. No Python or C++ build tools are needed, and `npm ci` works on both
npm 10 and npm 11. If a future dependency needs its install script, run it explicitly or relax that
setting deliberately.

Environment variables (see `.env.example`):

| Variable | Default | Notes |
| --- | --- | --- |
| `PORT` | `3001` | Render sets this automatically in production. |
| `SESSION_SECRET` | dev fallback | Required in production, at least 16 characters. The server refuses to start without it when `NODE_ENV=production`. |
| `DATABASE_PATH` | `./data/creditcoach.sqlite` | Relative paths resolve from the repo root. `:memory:` is also accepted. |
| `NODE_ENV` | unset | Set to `production` in deployment (enables `Secure` cookies and `trust proxy`). |

The SQLite file is seeded on start only when the `users` table is empty. To reset a local database,
stop the server and delete `data/creditcoach.sqlite` (and any `-wal`/`-shm` files).

## Live demo

Not deployed yet. Follow [Deploy to Render](#deploy-to-render) and put the service URL here.

## Features (all working)

- **Profile picker and consent.** Three fictional profiles (Asha, Ravi, Meera). The continue
  button stays disabled until a profile is picked and the consent checkbox is ticked.
- **Score and band.** The illustrative score is shown on a horizontal 300–900 band scale with a
  marker, alongside the band name and a note that this is not a bureau score.
- **Six-month trend.** A line chart of the seeded history; the last month always equals the
  computed score. Each point is labelled and the chart has a text description.
- **Five factors.** Payment history, credit utilisation, account age, credit mix and new
  enquiries, each with a subscore status shown as text ("Good", "Okay", "Needs attention"), a
  plain-language reason and its weight. The UI states that the weights are our own assumption.
- **Ranked next actions.** Point-bearing actions are shown only when their estimated gain is
  positive, sorted by gain then lower effort; "Keep your oldest account open" is always last with
  no point estimate. Gains are computed by re-running the score engine on the changed report.
- **Mark actions done.** Saving goes to SQLite and survives a page reload. Marking actions done
  does not change the score, and un-ticking removes the saved state.
- **Simulator.** Sliders for card balance (0 to the card limit), late payments (0–6) and new
  enquiries (0–6). Requests are debounced by 200 ms, the result is labelled "Estimate" and shows
  the score and change, and Reset returns to the report values. Nothing is saved.
- **Delete my data.** Confirmation, then removes the user's completed actions and consent,
  clears the cookies and returns to the profile picker with a notice.
- **States and accessibility.** Loading, error-with-retry and empty states; labelled native
  controls; visible focus; skip link; keyboard-only sign-in and sliders; text labels alongside
  colour; money formatted with `en-IN` grouping (`Rs 1,00,000`); single column at 360px with no
  sideways scroll.

**Cut from scope:** nothing that the docs asked for. Out-of-scope items from `docs/01-product.md`
(real bureau APIs, signup, payments, loan offers, chatbot, email/SMS reminders) were not built.

## Architecture

React client → Express API → services (score engine, recommendations) → SQLite. The mock bureau
module implements an interface, so a real provider could replace it.

```mermaid
flowchart LR
  Client["React client (Vite build in client/dist)"] -->|"JSON on /api + signed cookie"| API["Express API"]
  API --> Guards["helmet, rate limit, zod validation, session and consent checks"]
  API --> Services["Score engine + recommendations (pure functions)"]
  API --> Bureau["BureauProvider interface (MockBureau)"]
  Bureau --> DB[("SQLite")]
  API --> DB
  API -. "serves static client + SPA fallback" .-> Client
```

- `client/` — React 19 + Vite + TypeScript, plain CSS, Source Sans 3 bundled with `@fontsource`
  (latin 400/600/700) with system fallback. No router: session check → picker or dashboard.
- `server/` — Express 5, better-sqlite3, zod 4, cookie-parser, helmet, express-rate-limit.
  - `src/services/scoreEngine.ts` — pure score, band, factor and reason calculations.
  - `src/services/recommendations.ts` — pure ranked action builder.
  - `src/services/history.ts` — deterministic six-month history generator.
  - `src/bureau/index.ts` — `BureauProvider` interface and `MockBureau` (reads `reports`).
  - `src/db/` — schema, connection and idempotent seed.
  - `src/app.ts` — `createApp` with routes and middleware (injectable for tests).
  - `src/config.ts`, `src/index.ts` — environment loading, startup and graceful shutdown.
- `shared/` — type-only package (`@creditcoach/shared`) imported with `import type`, so it compiles
  away and needs no build step at runtime.

### Scoring model (illustrative, our own assumption)

`score = round(300 + 600 × (0.35P + 0.30U + 0.15A + 0.10M + 0.10E))`

- **P** payments: `max(0, 1 − 0.25 × latePayments24m)`
- **U** utilisation `r = balance / limit`: `r ≤ 0.10 → 1`, `≤ 0.30 → 0.9`, `≤ 0.50 → 0.65`,
  `≤ 0.75 → 0.35`, else `0.1`; limit 0 → `0.5`
- **A** age: `min(1, avgAgeMonths / 84)`
- **M** mix: both types → 1, one type → 0.6, none → 0.3
- **E** enquiries in 6 months: 0 → 1, 1 → 0.85, 2 → 0.65, 3 → 0.4, 4+ → 0.2

Bands: below 550 Poor; 550–649 Needs work; 650–749 Fair; 750+ Good. Factor status: subscore ≥ 0.85
Good, ≥ 0.6 Okay, otherwise Needs attention. Seed scores: Asha 672, Ravi 592, Meera 756.

### API

All responses are JSON. Errors have the shape `{ "error": { "code": "...", "message": "..." } }`.

| Method | Path | Session | Consent | Purpose |
| --- | --- | --- | --- | --- |
| GET | `/api/demo-users` | No | No | List the three demo profiles. |
| POST | `/api/login` | No | No | Body `{ "userId": number }`. Sets a signed `httpOnly`, `sameSite=lax` session cookie (`Secure` in production) and a non-secret hint cookie. |
| POST | `/api/logout` | Yes | No | Clears the cookies. |
| POST | `/api/consent` | Yes | No | Records consent for the signed-in user; idempotent. |
| GET | `/api/dashboard` | Yes | Yes | User, score, band, factors, history, actions with done state, and simulator starting values. |
| POST | `/api/simulate` | Yes | Yes | Body `{ cardBalance?, latePayments?, enquiries? }`. Returns `{ score, delta }`; saves nothing. |
| PUT | `/api/actions/:id` | Yes | Yes | Body `{ done: boolean }`. Action ids: `pay-down`, `pause-credit`, `on-time`, `keep-old`. Idempotent. |
| DELETE | `/api/me/data` | Yes | No | Deletes the user's `completed_actions` and `consents` rows, clears cookies, returns 204. |

The user id is taken only from the signed cookie. `dashboard`, `simulate` and action updates return
403 until consent exists. Missing/invalid input returns 400, unknown API routes return 404, and
`/api` is limited to 300 requests per minute per IP (429 after that).

### Database

SQLite tables match the architecture doc: `users`, `reports`, `score_history`, `consents`,
`completed_actions`. Amounts are integer rupees; `month` is `YYYY-MM`; timestamps are ISO-8601 UTC.
Foreign keys are enabled and the file database uses WAL mode. Seeding inserts the three profiles and
six months of history in one transaction, only when `users` is empty.

## Testing and verification

- `npm run typecheck` — TypeScript 7 checks `shared`, `server` (including tests) and `client`.
- `npm test` — 78 Vitest tests in 6 files:
  - score engine: three seed scores, Asha at balance 30000 → 771, every U and E boundary, limit 0,
    payments/age/mix, band and status boundaries, 4,704 report combinations staying inside 300–900,
    factor order/weights/reasons;
  - recommendations: ranking and gains for all three profiles, keep-old last, positive-gain filter,
    exact 30% boundary, zero limit, "takes months" wording, no loan/borrowing advice;
  - history and seed: month ranges across a year boundary, last point equals score, clamping,
    seed-once idempotency, table list;
  - config: production secret requirement, port validation, path resolution;
  - API (supertest): auth required on every protected route, signed/hint cookie attributes, tampered
    and forged cookies rejected, invalid login/simulate/action bodies rejected, consent gate,
    dashboard values for all three profiles, simulator values and no writes, action persistence and
    idempotency, delete-data isolation between users, logout, 404/JSON/413 errors, rate limit 429.
- `npm run build` — compiles the server with `tsc` and runs `tsc --noEmit && vite build` for the client.
- **Manual browser verification (not committed as tests):** the built app served by Express was
  driven in Microsoft Edge with a temporary Playwright script and screenshots at 1280px and 360px.
  51 checks covered the three profiles, action order, simulator values and reset, persistence across
  reload, delete flow, keyboard-only sign-in/slider/skip link, focus visibility, 360px overflow and
  console errors; 13 more checks forced failures to exercise error + retry states. All passed and
  console errors were zero in normal flows. Production mode (`NODE_ENV=production`) was smoke-tested
  for CSP, HSTS, `Secure` cookies and dashboard loading. `npm run dev` was smoke-tested through the
  Vite proxy.
- **Fresh clone verification:** from a clean `git clone`, `npm ci --include=dev`, `npm run typecheck`,
  `npm test`, `npm run build` and `npm start` (`NODE_ENV=production`) were run. The start smoke test
  checked `GET /api/demo-users` (200), the built HTML at `/`, login cookies and dashboard data.

Not covered: there is no committed end-to-end/UI test suite, no load testing, and browser checks used
Edge only. The demo login is not real authentication (see Assumptions).

## Deploy to Render

Render can run the whole app as one Node web service. The agent cannot create accounts, so these are
the owner steps.

### 1. Push to GitHub

1. Create a new empty repository on GitHub (for example `creditcoach`). Do not add a README or
   `.gitignore`; this repo already has history on `main`.
2. In this project folder, point the existing local repo at it and push:

       git remote add origin https://github.com/<your-username>/creditcoach.git
       git push -u origin main

   If HTTPS asks for credentials, use your GitHub username and a personal access token, or sign in
   with GitHub CLI / GitHub Desktop instead.

### 2. Create the Render web service

1. Sign in at [render.com](https://render.com) (signing in with GitHub is easiest) and allow access
   to the repository.
2. Click **New +** → **Web Service**.
3. Connect the `creditcoach` repository.
4. Fill in:
   - **Name:** `creditcoach` (any name works)
   - **Language / Runtime:** Node
   - **Region:** closest to you
   - **Branch:** `main`
   - **Root Directory:** leave blank
   - **Build Command:** `npm ci --include=dev && npm run build`
   - **Start Command:** `npm start`
   - **Instance Type:** Free (or Starter for no spin-down)
5. Expand **Advanced** and set **Health Check Path** to `/api/demo-users`.
6. Under **Environment Variables**, add:
   - `NODE_ENV` = `production`
   - `SESSION_SECRET` = a random value of at least 32 characters. Generate one with:

         node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

   Do not set `PORT`; Render provides it. `DATABASE_PATH` is optional (defaults to
   `./data/creditcoach.sqlite`).
7. Click **Create Web Service**. Render runs the build and start commands.
8. Watch the logs for `Seeded demo profiles.` and `CreditCoach listening on http://localhost:<port>`.
   When the deploy is live, open `https://<your-service>.onrender.com`.
9. Check: picker loads; Asha shows 672 / Fair; simulator at balance 30,000 shows 771 (+99); mark an
   action done, reload, and confirm it is still done; Delete my data returns to the picker.
10. Paste the service URL under [Live demo](#live-demo) in this README and push the commit.

### Host notes

- **Free plan:** the service sleeps after inactivity, so the first visit can take up to about a
  minute to wake. Its disk is ephemeral, so every restart or redeploy wipes the SQLite file; the
  app reseeds the demo profiles on start. Saved actions and consent reset with it.
- **Persistent data:** attach a paid Render disk mounted at a writable path and set `DATABASE_PATH`
  to a file inside it (for example `/var/data/creditcoach.sqlite`), or move to PostgreSQL.
- **Other hosts:** use the same build command (`npm ci --include=dev && npm run build`), start
  command (`npm start`), health check (`GET /api/demo-users`) and environment variables. The service
  listens on `process.env.PORT`. The committed `.npmrc` keeps installs free of native compilation.
- **Database query test:** `GET /api/demo-users` returns 200 without auth and is also the Render
  health check.

## Demo script (about 2 minutes)

1. **0:00** Open the site. Point out the demo notice: fictional data, illustrative model, not a
   bureau score. Pick **Asha, high card use**, tick consent, click **See my illustrative score**.
2. **0:15** Score **672**, **Fair**, sitting on the 300–900 band scale; six-month trend ends at 672.
3. **0:30** Next actions: pay Rs 38,000 to reach 30% card use (+99 points, medium effort), pay on
   time (+52, takes months), pause new credit applications (+9), and keep the oldest account open
   (no estimate, always last). Tick **Done** on the first action, reload the page, and show it is
   still done while the score stays 672.
4. **0:50** Factors: utilisation at 68% is the one "Needs attention"; payment history and others
   "Okay"; new enquiries "Good". Mention the weights are our own assumption.
5. **1:10** Simulator: drag card balance to Rs 30,000 → **Estimate 771 (+99 points)**. Drag late
   payments to 0 → 724. Click **Reset** → back to 672. Stress that nothing is saved.
6. **1:35** Click **Delete my data**, confirm, and show the picker notice. Pick Ravi → **592**, band
   **Needs work**, actions reorder (on-time first). Meera shows **756 / Good** if time allows.
7. **1:50** Close: rule-based and explainable, bureau data mocked behind an interface, SQLite seeded
   on start, one small service.

## Likely interview questions

1. **How is the score calculated?**
   `server/src/services/scoreEngine.ts` is pure: five subscores (payments, utilisation, age, mix,
   enquiries) with fixed weights 35/30/15/10/10, scaled to 300–900 and rounded. Subscore functions
   are exported and unit-tested at every boundary, including limit 0 and utilisation/enquiry tiers.
   The weights and bands are our own assumption, stated in the UI and README; it is explicitly not a
   bureau score.
2. **How are recommendations produced and ordered?**
   `buildRecommendations` computes the current score, then scores counterfactual reports: a pay-down
   to 30% utilisation (Rs X = balance − floor(0.3 × limit)), enquiries reset to 0, or one late
   payment dropping off. Each candidate is kept only if the rounded gain is greater than 0, sorted
   by gain descending and then lower effort, with "keep-old" appended last and no point estimate.
   Rule-based logic is explainable and testable, and tests assert no loan/borrowing advice.
3. **How do auth and consent work, and what are the limits?**
   `POST /api/login` validates `userId` with zod and sets a signed `httpOnly`, `SameSite=Lax` cookie
   (HMAC-signed with `SESSION_SECRET`, `Secure` in production). Middleware reads the user id only
   from that cookie, and `requireConsent` checks the `consents` table → 403 until consent exists.
   Delete removes actions and consent and clears cookies. This is demo login, not real auth: there
   are no credentials and the signed cookie is stateless, so a copied old cookie still identifies
   the demo user but has no consent and sees 403. Production adds helmet CSP/HSTS, a 10 kb JSON
   limit, strict zod objects, a 300/min rate limit and `trust proxy` for Render.
4. **Why this repo structure and deployment shape?**
   npm workspaces for `client`, `server` and a type-only `shared` package; shared imports use
   `import type`, so they erase at build time and there is no runtime dependency on TS. Root scripts
   orchestrate dev (`concurrently`), tests, typecheck and build. Express serves `client/dist` with a
   fallback to `index.html` for non-`/api` GETs, so one Node service on Render serves both UI and
   API, which keeps hosting simple and avoids CORS.
5. **Why SQLite, and what happens on restart or redeploy?**
   better-sqlite3 with five tables matching the architecture doc; foreign keys on and WAL for files.
   `seedIfEmpty` checks the `users` count and seeds users, reports and six months of history in one
   transaction, so restarts do not duplicate data. On a free Render instance the disk is ephemeral,
   so a restart wipes the file and it reseeds. That is fine for a demo; production would use
   PostgreSQL (and a persistent disk or managed DB).
6. **How does the mock bureau boundary work?**
   `BureauProvider` has `getReport(userId): CreditReport | null`. `MockBureau` maps the seeded
   `reports` row into the shared `CreditReport` type. `createApp` accepts a bureau instance (tests
   rely on the default), so a real provider can replace `MockBureau` without changing scoring,
   recommendations or routes; a real integration would also need authorised access and its own
   client, timeouts and caching.
7. **How does the simulator stay responsive and race-free?**
   Sliders are native range inputs initialised from the `simulator` values in the dashboard payload
   (limit, balance, late payments, enquiries). Changes wait 200 ms before `POST /api/simulate`; the
   server merges overrides into a copy of the report, validates integer bounds and balance ≤ limit,
   and returns score plus delta without writing. Cleanup clears the timer and aborts the fetch, and
   a request counter ignores stale responses. Reset restores defaults and re-requests; errors show
   a Retry button. The result is labelled "Estimate".
8. **How did you test it, and what is not covered?**
   78 Vitest tests cover the engine boundaries and seed scores, recommendations, history, seed,
   config and API behaviour (auth, tampering, consent, validation, persistence, delete isolation,
   rate limit). Typecheck and production build are run in CI-like local checks. UI flows, keyboard
   use, 360px layout, console errors and forced error/retry states were verified in Edge with a
   temporary Playwright script that is not committed; a fresh clone was installed, tested, built and
   started. Not covered: a committed E2E suite, other browsers, load testing, and real bureau or
   production auth. Also note the trend chart uses a padded y-axis (labelled) so gentle changes are
   visible, while the headline score uses the full 300–900 scale.

## Decisions and trade-offs

- **Mock bureau:** real bureau data needs authorised access; the interface keeps the swap point clear.
- **SQLite seeded on start:** simple for a demo; ephemeral hosts reset; use PostgreSQL and persistent
  storage in production.
- **Rule-based advice:** every recommendation can be explained and tested; no model to train.
- **Demo login:** picker-based and not real authentication; the signed cookie only stops tampering.
- **Type-only shared package:** no runtime coupling between client and server; types disappear at build.
- **`ignore-scripts=true` in `.npmrc`:** better-sqlite3 13 ships prebuilt binaries and esbuild ships
  platform packages, so dependency install scripts are not needed. Without this, some npm versions
  try `node-gyp rebuild` for better-sqlite3 on a clean install, which fails without Visual Studio
  build tools (and adds needless build time on hosts).
- **Session hint cookie:** a non-secret, readable `cc_session_hint=1` cookie lets the client skip a
  guaranteed-401 session check on first visit, keeping the browser console clean. The server never
  reads it for authorisation.
- **Trend axis:** the trend chart pads its y-axis to the data range with labelled grid lines so a
  few points of movement are visible; the headline score uses the full 300–900 band scale.
- **Single service:** Express serves the built client and `/api`, so deploy is one web service.

## Assumptions

- The scoring weights, subscore tiers, bands and factor status thresholds are the model from
  `docs/03-score-engine.md` and are our own assumption, not an industry standard.
- `GET /api/dashboard` returns `user` (so a reload can name the profile) and `simulator`
  (`cardLimit`, `cardBalance`, `latePayments`, `enquiries`) in addition to the documented fields,
  because the UI needs slider limits/starting values.
- Consent is per user and persists until "Delete my data". Logout only clears cookies; no session
  table exists in the documented schema. A copied signed cookie from before deletion still
  authenticates the demo user, but has no consent, so protected routes return 403 until consent is
  accepted again.
- `keep-old` is shown with "Low effort" and no point estimate. Action ids are the four documented
  ids; unknown ids are rejected with 400. Setting an action done is idempotent.
- Simulator inputs accept integers: `cardBalance` 0 to the user's card limit, `latePayments` and
  `enquiries` 0–6 to match the sliders. Unknown fields are rejected. Amounts are integer rupees.
- Seed names, descriptions and trend offsets are invented. Trend months are the six UTC calendar
  months ending at first seed; each profile has its own deterministic gentle offset ending at the
  computed score. Seeding runs only when `users` is empty.
- In non-production, a fixed development fallback secret is used if `SESSION_SECRET` is unset.
  Production requires a secret of at least 16 characters and fails fast otherwise.
- The session cookie is a browser-session cookie (no `maxAge`). Delete returns 204; login returns
  `{ ok, user }`; consent returns `{ acceptedAt }`; action updates return `{ id, done }`.
- The built client is served whenever `client/dist/index.html` exists. Dev uses Vite on port 5173
  proxying `/api` to port 3001. Fonts are bundled locally via `@fontsource`; no external CDN.
- Passwords, signup, real bureau access, reminders, payments and loan offers are out of scope per
  `docs/01-product.md` and were not built.

## Next steps

Authorised bureau integration, real authentication, PostgreSQL, due-date notifications (email/SMS
reminders for payment dates), a committed browser E2E test suite, and deployment to a paid instance
with persistent storage.
