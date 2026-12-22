# Acceptance: Restore re-erases deleted accounts and erased members (B357)

Each line becomes one test with the same words. Sources: backlog row B357 (review of #618),
Edan's answer on issue #189 (erased data is erased again after any restore), B230
`../2026-12-18-2231-re-erase-after-restore/`, B232 out of scope "Erased people in backups and
restore re-erase", B323 `../2026-12-22-0130-delete-my-account/` (what a delete erases),
`reference/product-spec.md` data retention and backups. DB lines are pgTAP in
`supabase/tests/people_re_erase.sql`; restore lines in `scripts/restore-check.test.mjs` and
`scripts/restore/restore.db.test.mjs`.

## The list of deleted accounts

- [ ] Given Dani deletes her account, when `identity.deleted_accounts` is read, then it has one row with her user id and her deletedAt, and nothing else
- [ ] Given Dani deleted her account, when she sends delete again, then the list still has one row for her with the first time
- [ ] Given a delete that is refused (open balance or started job), when the list is read, then it has no row for that person
- [ ] Given an account deleted before this change, when the migration runs, then the list has a row for it with its deleted_at
- [ ] Given the list, when its columns are read, then it has no name, phone, username, email or other personal column
- [ ] Given the list, when anyone (the database owner too) updates, deletes or truncates, then the database refuses (append-only)
- [ ] Given Dani deletes her account, when the database is read, then every B323 delete test still passes (the identity steps now run through `identity.erase_account_data`)

## Re-erase a deleted account

- [ ] Given a copy restored from before Dani deleted her account, with her name, phone, username, login email and password, sessions, invites, saved filters, notification settings and push tokens back, when `platform.re_erase()` runs, then they are gone or null again and her user row is soft deleted with her listed time
- [ ] Given that copy with Dani's live memberships, when re-erase runs, then each is ended and her GPS points, fix request notes, picked places, quiet hours and feedback text there are gone, as after the delete
- [ ] Given that copy where Dani still has a started job, when re-erase runs, then she is erased anyway (the delete was already done)
- [ ] Given a copy where an open invite from a business Dani never joined holds the phone of her user row only, when re-erase runs, then its name and phone are gone and it is closed (accounts replay before member erases)
- [ ] Given a listed account whose user row is not in the copy, when re-erase runs, then nothing fails and nothing changes

## Re-erase an erased member

- [ ] Given a copy restored from before the owner erased Dani in Bright Home, when re-erase runs, then her Bright Home membership is ended and her points, fix request notes, picked places, quiet hours and feedback text there are gone
- [ ] Given that copy where Dani is still in Lock Co, when re-erase runs, then her name and phone stay (Lock Co still knows her), as after the live erase
- [ ] Given Dani erased in Bright Home and later in Lock Co, both listed, when re-erase runs on a copy from before both, then her name, phone, username and login are gone
- [ ] Given a copy where Dani joined Bright Home again after her erase there (B284), when re-erase runs, then her new membership and data stay
- [ ] Given a listed erase whose business or person is not in the copy, when re-erase runs, then nothing fails and nothing changes

## Replay as a whole

- [ ] Given a copy with an erased customer, an erased member and a deleted account to replay, when re-erase runs, then it answers 3, and a second run answers 0 and writes no audit row
- [ ] Given a re-erase of a person, when the audit log is read, then the changed personal columns show "changed" and no audit row holds an old value
- [ ] Given a re-erase of a person, when jobs, job amounts, ledger lines and balances are read, then they are unchanged and the person reads as "Removed person"

## Restore (scripts)

- [ ] Given `erased.sh export <dir>`, when it reads the source, then its session is read-only and it writes erased_customers.csv, erased_members.csv and deleted_accounts.csv holding only ids and times
- [ ] Given a dump taken before an owner erase and an account delete, and the newest lists exported after them, when the dump is restored and the lists applied, then the person holds no personal data and the check passes
- [ ] Given a restore without newer lists, when `restore.sh` ends, then it re-erased from the copy's own lists and printed how many; `erased.sh apply` with a dir writes the count to re_erase_count there
- [ ] Given a copy where a listed account still has a name, phone, username, login or live membership, or a listed member erase still has a live membership from before it, when the check runs, then the erased check fails and names only counts and ids, never a value
- [ ] Given a copy where every listed customer, member and account is clean, when the check runs, then it prints one ok line for erased with the three counts, zeros included
- [ ] Given a replay that erased people again and deleted logins, filters or settings rows, when the row count check runs, then those tables may hold fewer rows and the two identity lists more, and every other table must match
- [ ] Given a copy where the replay erased no one (re-erase count 0 or unknown), when the row count check runs, then fewer logins, filters, settings, places, quiet hours or push tokens than the manifest fail
- [ ] Given `restore-check.mjs check <manifest>`, when a re_erase_count file from erased.sh apply sits next to the manifest, then the check reads it; with none, the count is 0
- [ ] Given a dir holding a single quote, when erased.sh export or apply or restore.sh starts, then it stops before any psql call
- [ ] Given the runbook in `infra/README.md`, when it is read, then it says to export the newest lists folder before any restore and to apply it and run the check before switching over

## Permissions

- [ ] Given the API role, when it reads or writes `identity.deleted_accounts`, then it is refused
- [ ] Given a signed-in owner or tech, when they read `identity.deleted_accounts`, then they get no row (RLS, no policy, no grant)
- [ ] Given anon, authenticated, service_role or the API role, when they call `identity.erase_account_data`, `identity.re_erase_member` or `identity.re_erase_account` directly, then they are refused (granted to no one)
- [ ] Given a listed member erase of business A, when re-erase runs, then the person's membership, points and values in business B are unchanged
- [ ] Given the table check, when it runs, then `identity.deleted_accounts` is a named exception with no business_id and RLS on

## Out of scope

- **A sole owner's business closed by Delete my account comes back open in a restored copy**:
  should the replay close it again (members lose access) or leave it to the 30-day undo?
  Product decision, tied to needs-edan #623. The list here holds no business ids
- Keeping personal data in backups 90 days at most (B231, blocked with B182); reading dumps from
  the backup bucket; a real hosted restore; Storage files
- Any API route or app screen: no user starts a re-erase
