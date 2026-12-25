# Tasks: help and the email limit say what happens

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-25
Traces: B493 finishes B328 (roadmap "Release basics"); B647 finishes B585 (`reference/product-spec.md`, "Dev security").
Edan has not seen the words, they are ours ("Autopilot defaults" in `shape.md`)

- [x] 1. Spec
- [ ] 2. Red: shared client, phone help and email change, web hint
- [ ] 3. Tests of part 3: phone Me and Help routes, web router. Break the code once to see each fail
- [ ] 4. Green, shared: `retryAfterSeconds` in `contract/client.ts` (look at #918 first)
- [ ] 5. Green, phone: `change-email-form.ts` (both calls), `help.ts`, `HelpScreen`, `ContactCard`, texts
- [ ] 6. Green, web: the hint and its text
- [ ] 7. Bundle still under `apps/mobile/bundle-limit.json`, not raised; write the growth in the PR
- [ ] 8. `pnpm verify` green, reviews (code, spec, security), retro, PR ready
