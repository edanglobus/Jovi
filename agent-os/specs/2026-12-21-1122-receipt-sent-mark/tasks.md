# Tasks: Past job timeline marks "receipt sent" (B319)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-21

Every line traces to product spec F6 (receipt email when the customer gave an email), product
spec 1 (records with receipt), F3 (status changes), 8.6 (deny by default) and the approved design
73:4165 ("Closed · receipt sent"; 268:9504 keeps the Timeline). Choices in `shape.md`
"Decisions" are small and reversible; a "not sent" line or resend is out of scope.

- [x] 1. Save spec documentation (`shape.md`, `acceptance.md`, `standards.md`)
- [x] 2. Red (`test-writer`): add `receiptSentAt` to `jobMoneySchema` in `contract/jobs.ts`,
      `pnpm contract`, stage `openapi.yaml`; messaging `receipt.test.ts` and
      `receipt.repo.db.test.ts`; jobs route and db tests; phone `past-job.test.ts`
- [x] 3. Migration: `messaging.receipt_sends`, `mark_receipt_sent`, `receipt_sent_at`,
      `jobs.job_money` replaced; `ReceiptRepo.markSent` (db and fake); `sendReceipt` marks
      after a sent email
- [x] 4. Jobs: `JobMoneyRepo` maps `receipt_sent_at`; `getJobMoney` answers it
- [x] 5. Phone: `timelineLines` takes `receiptSentAt`; `PastJobScreen` passes it from
      `useJobMoney`; `pastJob.timeline.closedReceiptSent` text
- [ ] 6. Check on a device: close a job with an email, open Past job. Skipped in autopilot (no
      device); Edan checks on the next build
- [x] 7. `pnpm verify` green, retro done, PR ready
