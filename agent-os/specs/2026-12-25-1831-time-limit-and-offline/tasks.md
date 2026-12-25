# Tasks: a time limit on calls, offline writes say so (B604)

Status: in progress
Spec approved by: Edan (approved backlog row and specs named in `shape.md`, derived by autopilot) on 2026-12-25
Choices those leave open, the new words too, are autopilot's, under "Decisions" in `shape.md`.

- [x] 1. Spec
- [x] 2. #905 merged: merge `pre-develop` in, so `query-client.ts` is here
- [x] 3. Failing tests from `acceptance.md` (red). Guards hold today: say so in the test
- [x] 4. `withinLimit` to shared; the web keeps its export and 10 s
- [x] 5. The three waits and the abort in `client.ts`
- [x] 6. `networkMode: "always"` for mutations in `query-client.ts`
- [x] 7. The words, web and phone
- [x] 8. A line in `http-contract.md` (the limit and the 30 s of Cloud Run go together) and in `web/app.md`
- [x] 9. Look at a write pressed offline in a real browser; check the phone bundle size
- [ ] 10. `pnpm verify`, reviews, retro
