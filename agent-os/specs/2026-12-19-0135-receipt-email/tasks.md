# Tasks: receipt email and receipt page on close (B126)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation (shape, acceptance, standards); contract `showReceipt` page
- [x] 2. Red: pgTAP `supabase/tests/receipt_email.sql` (JobDone row, function answers, expiry,
      grants)
- [x] 3. Red: messaging unit tests (receipt listener, receipt token, page HTML and headers) and
      db tests (repo reads, page against a real close); `showReceipt` added to `messagingPages`
- [x] 4. Green: migration `20261219095000_receipt_email.sql` (jobs trigger, doors,
      `messaging.receipt_email`, `messaging.receipt_page`)
- [x] 5. Green: receipt token, listener, text, repo reads, subscribe `JobDone`
- [x] 6. Green: receipt page in `mountMessagingPages`, wiring in `app.ts`
- [x] 7. Refactor; `supabase/AGENTS.md` definer list and architecture.md events line updated
- [ ] 8. `pnpm verify` green, retro done, PR ready
