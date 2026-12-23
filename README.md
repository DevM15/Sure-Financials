# CreditCoach

Understand your credit score, see what is hurting it and know what to do next.

> Demo project. All data is fictional and the score is an illustrative model, not a bureau score.

## Run locally
    npm install
    cp .env.example .env
    npm run dev      # client and API
    npm test
    npm run build && npm start

## Live demo
Agent: add URL after deployment.

## Features
Agent: list only what works.

## Architecture
Agent: add a short Mermaid diagram.

## Decisions and trade-offs
- Mock bureau: real bureau data needs authorised access.
- SQLite seeded on start: simple for a demo; use PostgreSQL in production.
- Rule-based advice: every recommendation can be explained and tested.
- Demo login: not real authentication.

## Assumptions
Agent: record them here.

## Next steps
Authorised bureau integration, real authentication, PostgreSQL, due-date notifications.
