# Standards for this spec

- API: `standards/api/http-contract.md` (contract first; `sendOffers` keeps its shape, only its
  words change; errors listed)
- Database: `standards/database/*`, `supabase/AGENTS.md`: new migration with
  `create or replace dispatch.send_offers` (same signature, so grants and
  `business_isolation.sql` stay), never edit `20261215102500_hand_back.sql`; pgTAP test
- Events: reuse `OffersSent` and `messaging.notify_offers` as they are (no change in
  `modules/messaging`)
- Web: `standards/web/app.md` (thin components, words and rules in plain `.ts`, `t()`, tokens,
  typed client); shared row words from `features/ui` (`rangeText`), feature door `index.ts`
- Security: `standards/security/permissions.md` (`job.assign` checked by the API on every call;
  the web hides by action for display only)
- Time: UTC in the API; "N min ago" and clock times in the business time zone on screen
- Tests: `standards/testing/tdd.md`, `test-types.md`; naming `standards/global/naming.md`,
  `agent-os/product/glossary.md`
