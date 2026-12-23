# Build plan

1. Scaffold repo, scripts (dev, build, start, test, typecheck), .env.example.
2. Score engine, recommendations and tests.
3. Database, seed, API, API tests (auth required, consent required, bad input rejected, delete works).
4. UI.
5. Polish, README, deploy.

If time runs short, cut in this order: trend chart, delete-data button, mobile polish.
Never cut: engine tests, dashboard, actions, deployment.

# Done when
- [ ] Fresh clone: install, test, build and start all succeed
- [ ] All three profiles show the expected scores
- [ ] Simulator updates and reset works
- [ ] Completed actions survive a page reload
- [ ] Usable at 360px and by keyboard
- [ ] No console errors
- [ ] README is complete and honest
