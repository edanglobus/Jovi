# Tasks: Owner correction below the parts cost asks to confirm (B78)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

- [x] 1. Save spec documentation; contract: `confirmPartsAboveAmount` and the 409 on `correctJobAmount` (defined, not wired)
- [ ] 2. Tests (red): contract, use case, route, route db; `pnpm contract`, stage `openapi.yaml`
- [ ] 3. `decide` refuses with `partsAboveAmount` unless confirmed; repo rolls back with the new outcome; route maps the 409 (green)
- [ ] 4. Docs, `pnpm verify`, reviewers, retro, PR ready
