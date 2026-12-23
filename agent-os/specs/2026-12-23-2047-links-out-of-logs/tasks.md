# Tasks: links-out-of-logs

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

- [x] 1. Spec
- [x] 2. Red: `scripts/link-logs.test.mjs`; `scripts/email-alert.test.mjs` (the filter's new last line replaces the
      `AND NOT ... "rejected"` part); `integrations/email/email.test.ts`; `platform/email-failure.test.ts`;
      identity tests for the three lines (invite and change notice lines have no log test today)
- [x] 3. `bootstrap/logs.tf`: the path list as a local, one exclusion per environment, `depends_on` the APIs
- [x] 4. `platform/email-failure.ts`: the safe reason; use it in `email-codes.ts`, `invites.ts`, `password-logins.ts`
- [x] 5. `resend.ts`: read a 400 or 422; update the `EmailFailReason` comment in `port.ts`
- [x] 6. `bootstrap/alerts.tf`: the filter, its comment, and step 1 of the alert text (no more "may be a mistyped address")
- [x] 7. `infra/README.md`: 9 to add, or 3 to add and 3 to change if the alert is on already; the typo note goes;
      the two hand checks. `standards/global/logging.md`: a new link with a token goes on the list; Sentry must
      get route patterns only
- [x] 8. Terraform `fmt` and `validate` (the zip from releases.hashicorp.com works), `pnpm verify`, reviews
- [x] 9. Review fixes: a made-up referer or `/../` can't hide a call, `//e/` is left out, an unreadable 400 or 422
      alerts, the alert's text
- [ ] 10. Retro, PR ready
