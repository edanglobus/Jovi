# Tasks: Login & security edits (B278)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-20
Every line traces to the without-SMS spec (`2026-12-15-0510-login-without-sms`, choices 3 to 5,
approved #210), the login spec (`2026-12-13-0840-login`), B44 (`2026-12-19-0731-phone-password-login`)
and the approved design `design/mobile/new-edit-job-and-login-edits` (2026-12-20). The pending
email and the live username check need a product decision and are Out of scope.

- [x] 1. Save spec documentation (this folder)
- [x] 2. Red: `test-writer` writes one test per acceptance line (plain `.ts` in `features/me`:
      form state, error to message, the email draft; no API change, so no `pnpm contract`)
- [x] 3. `@jovi/ui` `Notice`: `tone="warning"` (warning icon, muted surface) and optional title;
      story updated
- [x] 4. `CodeBoxes` moves down to `@jovi/ui` with a story (no copy, no sideways import)
- [x] 5. `features/me`: forms and hooks (`use-change-password`, `use-change-username`,
      `use-change-email`, `use-email-change-code`), the in-memory email draft, results put in
      the `myLogin` query
- [x] 6. Screens and routes `change-password`, `change-username`, `change-email`,
      `change-email-code`; Login & security rows become buttons with chevrons; i18n `me.login.*`
- [ ] 7. `pnpm verify` green, reviewers, retro, PR #520 ready
