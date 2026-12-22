# Acceptance: Delete my account API (B323)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B323 (Edan 2026-12-22), glossary "Delete my account", the approved design
`design/v4/v0-release/` (`phone-delete-account`, `web-delete-account`), B232 / B284 erase,
B116 `last_manager`, B320 `ledger.tech_balances`, product-spec 8 (ledger and audit
append-only). Database lines are pgTAP `supabase/tests/delete_my_account.sql`; route lines
`account.routes.test.ts`. People: Avi sole owner of Bright Home, Dani and Mike techs of Bright
Home, Sam owner of Key Pro with Lee a co-owner, Jordan a tech of Key Pro and Bright Home.

## What deleting does (read)

- [ ] Given Dani has no open balance and no started job, when she reads her account deletion, then canDelete is true and Bright Home shows with closes false, no balances and startedJobs 0
- [ ] Given Dani is owed $85 by Bright Home, when she reads her account deletion, then Bright Home shows one balance with her id and 8500 cents and canDelete is false
- [ ] Given Dani has a job on the way in Bright Home, when she reads her account deletion, then Bright Home shows startedJobs 1 and canDelete is false
- [ ] Given Avi is the sole owner of Bright Home where Dani owes $310 and Mike is owed $85, when Avi reads his account deletion, then Bright Home shows closes true with both balances, Dani -31000 and Mike 8500, and canDelete is false
- [ ] Given Sam owns Key Pro with Lee, a co-owner, when Sam reads his account deletion, then Key Pro shows closes false and only Sam's own balance
- [ ] Given Jordan left Lock Co owing $40, when he reads his account deletion, then Lock Co is not listed
- [ ] Given Jordan is in Key Pro and Bright Home, when he reads his account deletion, then both show, by name

## Delete

- [ ] Given Dani can delete, when she deletes her account, then she gets 200 with deletedAt and no closed businesses
- [ ] Given Dani deleted her account, when the database is read, then her name, phone and username are null, her user row is soft deleted, her login email and password are gone and she has no session or refresh token
- [ ] Given Dani deleted her account, when she logs in with her email and password, then the login fails as a wrong login
- [ ] Given Dani deleted her account, when the owner of Bright Home reads balances, ledger lines and jobs, then her rows stay with techName null ("Removed person")
- [ ] Given Dani deleted her account, when audit.log is read, then each business she was in, except one her owner already erased her from, has an account.delete row with her id as actor and no personal values, and the ledger rows are unchanged
- [ ] Given Dani deleted her account, when the database is read, then her GPS points, fix request notes, picked places, quiet hours, saved filters and notification settings are gone and her open invites are canceled
- [ ] Given Dani has an accepted job not started and a waiting offer, when she deletes her account, then the job is Unassigned and the offer is closed
- [ ] Given Jordan left Lock Co, when he deletes his account, then he is erased in Lock Co too and reads as "Removed person" there
- [ ] Given Dani is owed $85 by Bright Home, when she deletes her account, then she gets 409 open_balance and nothing changes
- [ ] Given Dani has a job arrived, when she deletes her account, then she gets 409 started_job and nothing changes
- [ ] Given Dani deleted her account and her token is still valid, when she sends delete again, then she gets the same deletedAt and nothing is written
- [ ] Given a person with no business, when they delete their account, then they get 200 and one account.delete audit row with no business
- [ ] Given the owner erased Dani in Bright Home before, when Dani deletes her account, then Bright Home is not erased again, gets no account.delete row, and her erase time there stays

## Sole owner: the business closes

- [ ] Given Avi is the sole owner of Bright Home and every balance is settled, when he deletes his account, then he gets 200 with Bright Home in closedBusinessIds and Bright Home is soft deleted with a business.close audit row
- [ ] Given Avi closed Bright Home by deleting his account, when Dani, in no other business, calls the API, then her sessions are gone and Bright Home is not in her businesses
- [ ] Given Avi closed Bright Home and Jordan is still in Key Pro, when Jordan calls the API, then his session stays and he sees Key Pro only
- [ ] Given Avi closed Bright Home, when the database is read, then its jobs, ledger and audit rows are all still there
- [ ] Given Avi is the sole owner of Bright Home where Dani owes $310, when he deletes his account, then he gets 409 open_balance and nothing changes
- [ ] Given Sam owns Key Pro with Lee, when Sam deletes his account, then Key Pro stays open, Lee still manages it and Sam reads as "Removed person" there

## One rule, invites, retry (review of #618)

- [ ] Given Dani left Door Co with a job still arrived, when she reads her account deletion, then Door Co shows startedJobs 1 and canDelete is false
- [ ] Given Dani left Door Co with a job still arrived, when she deletes her account, then she gets 409 started_job and nothing changes
- [ ] Given Olga is the sole owner of Door Co where Tom has a job on the way, when she reads her account deletion, then Door Co shows closes true with every started job there and canDelete is false
- [ ] Given Olga is the sole owner of Door Co where Tom has a job on the way, when she deletes her account, then she gets 409 started_job and nothing changes
- [ ] Given Pat is an owner of Door Co who is turned off, when Olga and Pat read their account deletion, then Pat does not count as a co-owner (Door Co closes with Olga) and Door Co does not close with Pat
- [ ] Given Dani was invited to Bright Home (used and replaced) and to Key Pro (never joined), when she deletes her account, then every invite to her keeps no name and no phone and none is still open
- [ ] Given Dani's account is already deleted but her codes, sessions, filters, settings and a business she left were not cleaned, when she sends delete, then she gets her first deletedAt and all of them are cleaned

## Permissions

- [ ] Given a request with no token, when it reads or deletes an account, then it gets 401
- [ ] Given Dani, when she deletes her account, then only her rows change: Mike, Avi and Bright Home are unchanged
- [ ] Given Avi reads his account deletion, when Key Pro has open balances, then none of Key Pro shows (he is not in it)
- [ ] Given the definer, when anon, authenticated or service_role run identity.delete_my_account or identity.erase_member_data, then they are refused
- [ ] Given the owner erases a tech with eraseMember (B232), when the erase now runs on identity.erase_member_data, then the B232 and B305 tests still pass
- [ ] Given an account deletion answer, when it is sent, then it is no-store

## Out of scope

- **The 30-day undo** of a closed business (later, B387): the design says both "It cannot be
  undone" (the login) and "you get 30 days to change your mind" (the business). Who undoes it
  once the owner's login is gone (a pending login kept 30 days, or support restores it to a new
  account), and what happens to the business's data after 30 days (stays closed, or is purged,
  which the append-only ledger forbids today). This spec only soft deletes the business, so
  nothing is lost
- **Must the API require an export first**: no (default kept, #623); this spec leaves "export first" to the
  screens (B324, "Download my data") with the existing exports
- **Balances in a business the person left** (default kept, #623): they do not block here
  (a started job there does block)
- **A sole owner's business with another tech's started job** (default kept, #623): blocks with
  `started_job`
- **A fresh emailed code before the delete**: yes (Edan, 2026-12-22, #623), built in B391
  (`../2026-12-22-1804-delete-account-code/`) before the screens (B324)
- **Telling the techs** their business closed (push or email): no design
- **Screens**: B324
