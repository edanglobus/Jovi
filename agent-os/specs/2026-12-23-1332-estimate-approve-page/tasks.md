# Tasks: estimate email and approve page (B333, B517)

Status: approved
Spec approved by: autopilot default (standing rule: small, reversible choices) on 2026-12-23
The email link, the page and the notices come from the roadmap (light F16), Edan's design and B333. The cap
numbers and "Autopilot defaults" in `shape.md` are our picks, so this does not say Edan approved them

- [x] 1. Spec; contract: `showEstimate`, `answerEstimate`, two errors of `sendEstimate`, `pnpm contract`
- [x] 2. Red, SQL: `supabase/tests/estimate_approve_page.sql`; new functions in the lists of `business_isolation.sql`
- [x] 3. Red, API and shared: both pages in `messagingPages`; the two kinds and `everyone`; token, email, page, limits, routes
- [x] 4. Red, web and phone: words, refusals, settings filter, tap
- [x] 5. Migration
- [x] 6. `platform/document-email-limits.ts` (moved, invoices keep their names and numbers); count in `estimates.repo.ts`;
      daily cap kind `estimate`
- [x] 7. Messaging: token, `estimate-email.ts`, `EstimateSent` listener, `customer-page.ts` out of `receipt.page.ts`,
      `estimate.page.ts`; `app.ts` passes `jobs.decideEstimate`, caps `/e/*`; `web-host.ts` paths
- [x] 8. Notices: push words, phone and web words, phone settings and tap
- [x] 9. Web estimate words and refusals
- [x] 10. Docs: `architecture.md`, `supabase/AGENTS.md`, `apps/web/AGENTS.md` if it says "Mark as sent"
- [x] 11. B527 and the help question "How do I send an estimate?" (left for B333 by B328), from the reviews
- [ ] 12. Reviews (code, spec, security, db), page by eye, `pnpm verify`, `pnpm test:db`, retro, PR ready
