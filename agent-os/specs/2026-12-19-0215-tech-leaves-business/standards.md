# Standards for this spec

- API: `standards/api/http-contract.md` (contract first; `"signed_in"` plus `assertMember` for
  the caller's own records), `standards/api/modules.md` (identity `index.ts` is the only door)
- Database: `standards/database/*` (migrations append only, never edit a merged one; RLS;
  security definer doors granted to no one, `search_path = ''`; soft delete, audit trigger),
  `supabase/AGENTS.md`
- Security: `standards/security/permissions.md` (actions, not roles: `business.manage`)
- Money: ledger append only, balance per tech per business (`standards/database/money-and-time.md`)
- Tests: `standards/testing/tdd.md`, `test-types.md`, `permission-matrix.md`
