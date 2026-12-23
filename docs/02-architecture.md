# Architecture

React client -> Express API -> services (score engine, recommendations) -> SQLite.
A mock bureau module (server/src/bureau) returns seeded report data behind an interface, so a real provider could replace it.

## Tables
- users(id, name, description)
- reports(user_id, late_payments_24m, card_limit, card_balance, avg_age_months, has_secured, has_unsecured, enquiries_6m)
- score_history(user_id, month, score)
- consents(user_id, accepted_at)
- completed_actions(user_id, action_id, completed_at)

Seed on start only if the tables are empty. Amounts are integer rupees.

## API (JSON, under /api)
- GET  /demo-users
- POST /login {userId}        sets signed httpOnly, sameSite=lax cookie (secure in production)
- POST /logout
- POST /consent
- GET  /dashboard             score, band, factors, history, actions
- POST /simulate {cardBalance?, latePayments?, enquiries?}  returns score and delta, saves nothing
- PUT  /actions/:id {done}
- DELETE /me/data

Everything except demo-users and login needs the cookie. The user id comes only from the cookie.
dashboard, simulate and actions return 403 until consent is accepted.
Validate inputs with zod. Error shape: {error: {code, message}}. Add helmet and a basic rate limit.
