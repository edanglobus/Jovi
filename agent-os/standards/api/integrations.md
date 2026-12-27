# Integrations (Ports and Adapters)

- Folder per kind: `integrations/sms/` with `port.ts`, `<vendor>.ts`, `fake.ts`, `index.ts`
- Business code knows only the port interface
- `index.ts` picks the adapter from config. Nowhere else knows the vendor name
- A new folder says if it is free or which paid feature it counts as, in
  `modules/billing/domain/integration-costs.ts`; a test fails until it does (B677)
- A paid port reaches modules only counted, so an uncounted call does not compile: `app.ts` wraps it
  with the check of `billing` (`integrations/maps/counted.ts`, B678). Refused or the check fails: no
  vendor call. Given back only after a sure refusal (a 4xx, not 408)
- Customer emails are counted inside `messaging` (`application/counted-email.ts`, B684), as other modules send
  emails that no business pays for. There the check never stops one: if it fails, the email goes uncounted
- A new vendor that gets personal data is named in the Privacy Policy in the same PR: a test in
  `apps/web/src/features/legal` fails until it is (B325)
- Every port has a fake for tests and local dev. Default in dev is `fake`
- Webhooks enter at one route, `/webhooks/:provider`, verify the signature, then become events
- Never call a port inside `db.asCaller`/`db.asSystem`: commit first, then call the vendor.
  `createApp` wraps every port with `outsideTransaction` (`platform/outside-transaction.ts`), so a
  call inside a transaction throws `VendorCallInTransaction`. Wrap a new port there too
- Every port handed to background work (queue and outbox handlers) must be the
  `outsideTransaction` one, never the raw adapter. Queue handlers run outside any transaction
  and get a `signal` (5 minute limit, B200): pass it to vendor calls where they take one
- Use the `new-integration` skill
