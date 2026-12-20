# Tasks: Receipt photos keep a larger size (B237)

Status: approved
Spec approved by: Edan (#288 answer, V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation
- [x] 2. Write failing tests (red): `features/photos` (`photo-size`, `prepare-photo`, `send-photo`), `tech-job/save-photo`
- [x] 3. `photo-size.ts`: receipt constants and `photoRuleFor`; door exports
- [x] 4. `prepare-photo.ts`: `kind` input, rule and bucket limit per kind
- [x] 5. `send-photo.ts`: start asked with the photo's kind; `tech-job/save-photo.ts` passes `kind: "photo"`
- [x] 6. Docs: `apps/mobile/AGENTS.md` photo line (receipts 2400 px)
- [x] 7. `pnpm verify` green, reviewers, retro, PR ready
