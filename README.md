# CreditCoach

A fictional credit-score coaching demo built with **Next.js (App Router)**, **TypeScript**, **React**, and **zod** — with **no database**. Designed for zero-config deployment on **Vercel**.

> **Demo disclaimer:** All data is fictional. CreditCoach uses an illustrative scoring model with our own assumed weights — it is **not** a CIBIL or bureau score. It never collects PAN, Aadhaar, or card numbers.

## What works

- **Profile picker with consent**: choose from three fictional demo profiles (`Asha, high card use` → **672**, `Ravi, missed payments` → **592**, `Meera, short history` → **756**) and accept the consent notice before viewing the dashboard.
- **Full-width responsive dashboard**:
  - Score readout on a horizontal `300–900` band scale with marker + 6-month trend SVG chart.
  - Ranked **Next actions** with estimated point gain, effort label, and persistent **Mark done** toggles (saved in a signed `httpOnly` cookie; does not change the score).
  - **What's shaping your score**: five factors (`Payment history`, `Credit utilisation`, `Account age`, `Credit mix`, `New enquiries`) with text status labels and plain-language reasons.
  - **What-if Simulator**: sliders for card balance, late payments (0–6), and enquiries (0–6), debounced 200 ms, calling `POST /api/simulate`, labeled **Estimate**, with a Reset button.
- **Delete my data**: clears consent, completed actions, and session cookies, then returns to the profile picker with a confirmation notice.
- **Accessibility & polish**: labelled controls, keyboard navigation, skip link, visible focus states, status shown with text (not colour alone), `en-IN` rupee formatting, loading/error/empty states, and single-column `360px` mobile layout.

## Architecture (No Database)

- **UI (`src/app/`, `src/components/`)**: Next.js App Router with client components using the calm bank-statement design system (`#17263A`, `#F5F7F8`, `#FFFFFF`, `#0F6E68`, `#9A5B00`, `#B3261E`, `Source Sans 3`, tabular numbers).
- **Pure domain logic (`src/lib/`)**: `scoreEngine.ts`, `recommendations.ts`, `history.ts`, `format.ts`, and `bureau.ts` (`MockBureau` returning the 3 seeded profiles).
- **State (`src/lib/session.ts`)**: HMAC-SHA256 signed `httpOnly`, `sameSite=lax` cookie (`cc_state`) storing `{ userId, consentAt, doneActions }`, paired with a non-secret `cc_session_hint=1` cookie. Works across stateless Vercel serverless functions with no external database.
- **API routes (`src/app/api/`)**:
  - `GET /api/demo-users`
  - `POST /api/login` (`{ userId }`)
  - `POST /api/logout`
  - `POST /api/consent`
  - `GET /api/dashboard` (requires auth + consent)
  - `POST /api/simulate` (requires auth + consent)
  - `PUT /api/actions/[id]` (`{ done }`, requires auth + consent)
  - `DELETE /api/me/data` (requires auth; clears cookies)
- **Security**: `zod` strict validation, uniform `{ error: { code, message } }` responses, timing-safe HMAC verification, and security headers (`CSP`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) in `next.config.ts`.

## Assumptions

- State is persisted per browser in a signed `httpOnly` cookie instead of SQLite so the app runs cleanly on Vercel without a database. Clearing browser cookies or clicking **Delete my data** resets state.
- `SESSION_SECRET` has a local development fallback when `NODE_ENV !== "production"`, and is enforced to be at least 16 characters in production.
- Score weights (`35%` payments, `30%` utilisation, `15%` age, `10%` mix, `10%` enquiries) are our own assumptions for this illustrative demo.

## Local development

Requires Node.js `>=20`.

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Scripts

- `npm run dev` — start Next.js dev server
- `npm run typecheck` — run `next typegen && tsc --noEmit`
- `npm test` — run Vitest test suite
- `npm run build` — build production Next.js bundle
- `npm start` — run built production server

## Environment variables

See [.env.example](.env.example):

- `SESSION_SECRET` — required in production (at least 16 random characters). Generate with:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```

## Deploy to Vercel

1. Push this repository to **GitHub**.
2. Go to [vercel.com](https://vercel.com) → **Add New…** → **Project** → import the repository.
3. Vercel automatically detects **Next.js** (leave Build Command as `npm run build` and Output Directory as default).
4. Under **Environment Variables**, add:
   - `SESSION_SECRET` = a long random string (at least 16 characters)
5. Click **Deploy**. No database or extra services are required.

## Verification results

Latest run after the Next.js migration:
- `npm run typecheck`: passed (`next typegen && tsc --noEmit`).
- `npm test`: passed (`5` test files, `58` tests — `scoreEngine`, `recommendations`, `history`, `session`, and API route handlers).
- `npm run build`: passed (`next build` with Next.js 15.5.31).
