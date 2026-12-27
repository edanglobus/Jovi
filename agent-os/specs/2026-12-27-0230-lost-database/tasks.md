# Tasks: a lost database connection answers 503 (B844)

Status: approved
Spec approved by: autopilot (backlog row B844, error handling only) on 2026-12-27

- [x] 1. Spec
- [ ] 2. Red: tests of every acceptance line, not the guards
- [ ] 3. Green: `mapDbError`, the codes, `connect_timeout`; the admin door and `orDownPage` lose their own check
- [ ] 4. Green: the unsubscribe and receipt pages use `orDownPage`
- [ ] 5. Green: `errorsOf`, `pnpm contract`
- [ ] 6. Docs: `standards/global/errors.md` (the codes in `mapDbError`), `standards/api/http-contract.md` (common codes)
- [ ] 7. `pnpm verify` green, retro, PR
