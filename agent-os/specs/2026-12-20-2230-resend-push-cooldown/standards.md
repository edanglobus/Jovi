# Standards for this spec

- Database: `standards/database/*`, `supabase/AGENTS.md`: new migration with
  `create or replace dispatch.send_offers` (same signature, so grants and
  `business_isolation.sql` stay), never edit `20261220203300_resend_picked_offers.sql`; pgTAP test
- API: `standards/api/http-contract.md` (`sendOffers` keeps its shape, only its words change)
- Events: reuse `OffersSent` and `messaging.notify_offers` as they are
- Security: `standards/security/permissions.md` (`job.assign` checked on every call),
  `standards/security/input-and-data.md` (limits against abuse)
- Time: UTC, `clock_timestamp()` in the database
- Tests: `standards/testing/tdd.md`, `test-types.md`; naming `standards/global/naming.md`
