# Deploy and submit

Target: one Node web service on Render (or a similar free host).
- Build: npm ci --include=dev && npm run build
- Start: npm start
- Env: NODE_ENV=production, SESSION_SECRET (random). Listen on process.env.PORT.
- Health check: GET /api/demo-users
Free hosts may sleep and lose SQLite files; seeding on start handles the latter.

The agent cannot create accounts. Prepare everything, then give the owner exact click-by-click steps
for pushing to GitHub and deploying. Finish with:
- what works, what was cut, test results
- a 2-minute demo script
- 8 likely interview questions with answers based on this code
