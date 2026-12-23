# Tasks: New job price reads commas right (B492)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

Traces: product-spec F1 (optional price quoted on the phone, reference lines 92-102) and "money in
integer cents" (section "Data and ops"); backlog B492; `centsOfText` from #734.

- [x] 1. Save spec documentation; check every other phone money field
- [ ] 2. Red: `form.test.ts` from `acceptance.md`. The last two lines may pass already: they guard
      what must stay
- [ ] 3. Green: `form.ts` uses `centsOfText`; own `priceCents` and the unused `toCents` import go
- [ ] 4. `pnpm verify` green, reviews, retro, PR ready
