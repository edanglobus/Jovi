# Tasks: create an invoice and edit a draft on the web (B562)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

Traces: backlog B562, product spec F16 (light in V0), designs `web-estimate` and `web-invoice`, the B334, B335, B336 and
B486 specs. Choices they leave open are "decided by autopilot" in `shape.md`.

- [x] 1. Spec
- [ ] 2. Move the shared form parts down (`priced-form.ts`, `features/ui`) with the estimate tests green and unchanged
- [ ] 3. Red: `invoiceActions` and the card (`status` from `JobPanel`). Green
- [ ] 4. Red: create, its lost answers and refusals. Green
- [ ] 5. Red: the draft's form, save, send, new version. Green
- [ ] 6. Red: changed meanwhile, offline, leaving, permissions, business change. Green
- [ ] 7. Red: "marked paid" only when paid; move the keys' comment. Green
- [ ] 8. Look at 390, 900 and 1440 px in a real browser, the estimate page too
- [ ] 9. `apps/web/AGENTS.md`; `pnpm verify` green, retro, PR filled. Report the finding and proposed rows
