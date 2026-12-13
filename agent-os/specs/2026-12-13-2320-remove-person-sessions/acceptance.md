# Acceptance: Removing a person ends their sessions; the database's phone changes are audited (B46)

Sources: `reference/product-spec.md` 8.6 (removing or disabling someone ends their access at
once and keeps history; every change to people and money is in the audit log, ADR 0011) and the
B36 reviews: a removed person kept their Supabase sessions, and the phone changes the database
makes itself (`identity.users` has no `business_id`) left no audit row. All lines are pgTAP in
`supabase/tests/remove_person.sql`.

## Sessions

- [x] Given a person with sessions and refresh tokens, when they are removed, then every session and refresh token of theirs is gone
- [x] Given another person's sessions, when someone is removed, then those sessions stay
- [x] Given a person removed already, when their removed row changes again, then their new sessions stay

## Audit

- [x] Given a person in two businesses, when their verified login phone changes and the database follows it, then each business's audit log gets one identity.users row with the phone as "changed"
- [x] Given a person in two businesses, when they are removed, then each business's audit log gets one identity.users row naming the deleted_at change
- [x] Given a person in no business, when their phone changes, then the change is saved and no audit row is written
- [x] Given a person whose membership is disabled, when their phone changes, then that business's audit log still gets the row
- [x] Given a person's name and phone changes, when the audit log is read, then it holds no name or phone value
- [x] Given a change that changes no value, when it is saved, then no audit row is written

## Phone clash (B36 review follow-up, kept in team notes)

- [x] Given a number a live person holds, when another auth user verifies it, then the database rejects it with 23505
- [x] Given a number a live person holds, when another auth user verifies it, then that auth user's phone is unchanged

## Permissions

- [x] Given the new trigger functions, when their grants are checked, then no app role may run them

## Out of scope

- A remove-person route and screen (team screen, later); this slice is the database side
- The access token a removed person already holds stays valid until it expires (at most one
  hour); live RLS already blocks it (note in `supabase/AGENTS.md`)
- Memberships removed already get no audit row for the person (the business let them go). The
  coming remove-person route sets `identity.users.deleted_at` before it removes memberships, so
  each business still gets the removal row
- Hosted Supabase rights to delete `auth.sessions` (B57)
