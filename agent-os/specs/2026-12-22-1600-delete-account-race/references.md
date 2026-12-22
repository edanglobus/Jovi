# References for B356

- B323 spec `../2026-12-22-0130-delete-my-account/` (shape "Not locked"), PR #618
- Migration `supabase/migrations/20261222130000_delete_my_account.sql` (`identity.delete_my_account`
  lock order: memberships, user row, jobs, then invites)
- `identity.join_invite`: `20261221030000_invite_join_no_phone.sql` (B130)
- `identity.create_business`: `20261219183100_contact_phone_only.sql` (B132)
- Race gate: `apps/api/src/platform/testing/gate.ts` (`inOrderAtJobRow`, `expectNoCrash`)
