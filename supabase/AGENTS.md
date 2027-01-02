# Supabase (database)

- `migrations/`: SQL, one Postgres schema per API module. Name files
  `<yyyymmddhhmmss>_<name>.sql` (or `supabase migration new <name>`). Never edit a merged migration
- `tests/`: pgTAP tests for RLS, constraints and triggers. One assertion per acceptance line.
  `schema_rules.sql` (B176) reads the catalog: index starting with `business_id`, an index per
  foreign key, caller functions wrapped in `select` in RLS. `hot_query_plans.sql` checks the
  named hot queries read through their index on seeded data. `module_tables.sql` fails when a
  function uses another module's table: call that module's function instead
- Run them: `scripts/db-test.sh` (plain Postgres + pgTAP, no Docker; CI job `db` runs it). It
  makes a throwaway database, adds `scripts/db/supabase-stub.sql` (roles, `auth.uid()`,
  `auth.jwt()`), applies every migration and runs `pg_prove`. Needs a local Postgres superuser:
  `apt-get install postgresql-16-pgtap libtap-parser-sourcehandler-pgtap-perl`, start Postgres,
  `createuser -s $USER` as the postgres user
- With Docker you can also use `supabase start` then `supabase test db`
- Look at the local DB: `pnpm db:admin` (pgAdmin on :5050) or Studio on :54323. See
  `pgadmin/README.md`, also for why there is no pgAdmin in the cloud
- RLS helpers live in schema `platform`: `current_user_id()`, `my_business_ids()` (the caller's
  active memberships, read live) and `can(business_id, key)` (the caller's role in that business
  holds the action), plus the `set_updated_at()` trigger. Token claims never decide RLS (ADR 0010)
- Ids (B184): a new table's id is `id uuid primary key default platform.uuid_v7()` (time-ordered,
  RFC 9562), never `gen_random_uuid()`; `uuid_v7.sql` fails on any id default that isn't it.
  Tokens, idempotency keys and ids made inside function bodies stay random
- Never use an id as a link secret (ids show when they were made)
- Every business table gets the `audit` trigger (`audit.capture_change()`), bar the named signal
  table `jobs.board_changes` (B122: no id, no personal data, bumped by audited writes) and
  the derived summary `analytics.monthly_stats` (B177: kept by triggers on `jobs.jobs`,
  `jobs.job_parts` and `identity.businesses`, RLS on, no grant). `audit.log` is
  append-only for every role, the owner too; no one reads it through the app yet. Each new
  column goes into `audit.columns` (personal or not), or the audit test fails
- The app only reads (`authenticated` gets `select`); `anon` gets nothing but the file
  backup's reads with its own key (B419, policy `backup_read` on `storage.objects`)
- The API writes as role `jovi_api` (ADR 0014): it sets `request.jwt.claims` to the caller in each
  transaction and runs `security definer` functions granted only to `jovi_api` (B07:
  `identity.create_business`, `jobs.load_trade_pack`; B08: `identity.create_invite`,
  `identity.join_invite` (B38: no phone match, the token is the proof, needs a live identity user); B38: `identity.preview_invite` (no caller, a live invite's two names, end and the business's time zone only, B695); B29: `identity.disable_member`; B113: `identity.business_details`, `identity.update_business`; B82: `jobs.check_job_create`, a live
  right check before a paid vendor call; B226: `jobs.remember_pick`, `jobs.picked_place` (the caller's own pick, 24 hours, swept daily by `jobs.delete_old_picks`), `jobs.job_id_state` (free, here or taken, before a paid place lookup); B27: `analytics.business_time_zone`; B458: `analytics.owner_insights`, analytics.view_all live, sums from `analytics.owner_insights_on`, which takes `today` for the tests and is granted to no one; B464: `analytics.returning_customers` (analytics.view_all live; best customers only with customer.view), `analytics.call_again` (both live), sums from `returning_customers_on` and `call_again_on`, granted to no one; B268: `audit.record_jobs_export`, `audit.record_compare_export` (each export kind its own door, right checked live, never raw `audit.record`; the old membership-only `audit.record_export` was dropped in B269); B164: `identity.member_time_zone`, any active member; B597: `identity.business_tax_rate`, job.close live, only the saved tax rate; B80: `identity.my_businesses`, the caller's live memberships with names and owner flag; B483: `identity.my_name`, the caller's own name; B153: `jobs.list_saved_filters`, `jobs.save_filters`, own rows, cap 20 under an advisory lock; B407: `jobs.closed_job` (job.close and the own-job rule live, a done or canceled job) and `jobs.corrected_job` (job.change_amount_after_close live, a done job), the fresh read of a repeated close or correct, no lock; B124: `jobs.save_customer_email`, job.create or the person who closed the job done, through the door `customers.set_email` granted to no one; B125: `messaging.email_context` (any active member), `messaging.unsubscribe_target` and `messaging.unsubscribe_email` (no caller, after the API checked the link token), through the door `identity.business_for_email` granted to no one; B128: `messaging.on_the_way_email` (no caller, the outbox listener; job, customer email and tech name through the doors `jobs.on_the_way_job`, `customers.email_of`, `identity.member_name`, granted to no one; trigger `jobs.queue_on_the_way` writes `JobMovedOnTheWay`); B126: `messaging.receipt_email`, `messaging.receipt_page` (no caller, the receipt listener and page; doors `jobs.receipt_job`, `customers.name_of`, `identity.business_for_receipt`, granted to no one; B717: only `messaging.ask_receipt` writes `JobDone`, no trigger); B127: `messaging.review_request_email` (no caller, the review request queue item; doors `jobs.receipt_job`, `customers.email_of`, `identity.business_place_id`, granted to no one; trigger `jobs.plan_review_request` plans a `messaging.review_requests` row and its queue item through the door `messaging.plan_review_request`, B201); B201: `messaging.alert_stuck_job` (no caller, the stuck alert queue item; door `jobs.stuck_since`, granted to no one; trigger `jobs.plan_stuck_alert` plans the item through the door `messaging.plan_stuck_alert`); B112: `jobs.add_job_type`, `jobs.edit_job_type`, `jobs.archive_job_type` (business.manage; a type jobs use is never changed, an edit archives it and adds a version, `replaced_by`), `jobs.job_type_for_edit`; B157: `jobs.job_detail`, job.view_all, contact only with customer.view; B255 adds the customer id and the open offers through the door `dispatch.open_offers_of` granted to no one; B376: `dispatch.my_open_offers`, the caller's own open offers across businesses where they hold job.accept; what a tech sees of an offer is only in `dispatch.offer_card` (door `jobs.offer_job`, both granted to no one); B187 adds the quoted price and job percent, and `jobs.job_percent_peek`, team.manage, an open job's percents, price and parts, no lock; B310 adds the job type's price range in `job_type`; B367 adds `custom_field_list` (also in `jobs.work_view`) through the door `jobs.custom_field_list` granted to no one, `[]` when the contact is hidden; B577: `files.start_upload` answers the job's `tech_id` through the door `jobs.file_tech`, granted to no one; B314: `files.close_photo`, a job's newest ready photo through `jobs.file_access`, taker name through `identity.member_name`; B148: `files.start_logo`, `files.finish_logo`, `files.logo_of`, `files.remove_logo` (business.manage, checked live; one ready logo per business, the old one `replaced`), `files.logo_target` (no caller, after the API opened the logo link token), the five customer messaging answers carry `logoId` through the door `files.current_logo` granted to no one; private bucket `logos`); B454: `files.logo_for_invoice` (no caller only, 42501 with one: the logo of an invoice PDF, ready or replaced, never removed); B316: `jobs.job_money`, a done job's saved money and parts by payer, job.view_all checked live (not_found without it); B319: `messaging.mark_receipt_sent` (no caller, 42501 with one, only a live done job (B692), the JobDone listener after the send; one `messaging.receipt_sends` row per job, first time kept), `jobs.job_money` adds `receipt_sent_at` through the door `messaging.receipt_sent_at`, granted to no one; B327: `support.sender_is_member` (live membership, before the key and rate limits), `support.send_feedback` (any live member, writes `FeedbackSent`), `support.feedback_email` (asSystem only: no caller, the listener; sender name through the door `identity.live_member_name`, null once removed, granted to no one); B332: `jobs.create_estimate`, `jobs.job_estimate`, `jobs.estimate`, `jobs.edit_estimate`, `jobs.send_estimate`, `jobs.revise_estimate` (job.close and the own-job rule live; `jobs.estimates` and `jobs.estimate_lines` have no grant, a sent copy is frozen by trigger, only the status moves), `jobs.decide_estimate` (no caller only: the B333 approve page; approve sets the job's quoted price, writes `EstimateDecided` straight into `platform.outbox`); B385: `jobs.decide_estimate_by_hand` (job.view_all and job.close live, the owner says what the customer said; also a draft never sent; B417: `seen_at` is the `updatedAt` they saw, another one answers `estimate_changed`, null skips the check; `decided_by` is always `auth.uid()`), it and `jobs.decide_estimate` write only through `jobs.save_estimate_decision`, granted to no one; B335: `documents.create_invoice`, `documents.job_invoice`, `documents.invoice`, `documents.edit_invoice`, `documents.send_invoice`, `documents.revise_invoice`, `documents.pay_invoice` (job.close and the own-job rule live through the door `jobs.invoice_job`, granted to no one; `documents.invoices` and `documents.invoice_lines` have no grant, a sent copy is frozen by trigger; paying writes no ledger row; `customers.erase` and `customers.re_erase` clear them through `documents.erase_customer_details`, granted to no one); B410: `documents.resend_invoice`, `documents.invoice_pdf` (job.close and the own-job rule live; the PDF also needs `jobs.sees_customer`), `documents.invoice_to_email` (no caller only, 42501 with one: the queue item `documents.email_invoice`, which `send_invoice` and `resend_invoice` add with no requester through `documents.queue_invoice_email`; B452: a paid one carries `paidMark` {on, with}), Storage RLS on `invoices` asks `documents.may_read_invoice` (the same rule, granted to `authenticated`), doors granted to no one: `documents.invoice_emailed` (messaging skips the receipt), `documents.erased_invoice_ids` (files cleans up their PDFs); B421: `documents.undo_invoice_paid` (job.close and job.change_amount_after_close live; paid -> sent with `paid_undone_at` and `paid_undone_by`) and `documents.undone_invoice` (same rights, the fresh read of a repeated undo, no lock), the method it went out paid with is `documents.went_out_paid_with`, granted to no one; B591: `documents.cancel_invoice` (rights as the undo; a draft gets `deleted_at`, a sent, unpaid one `canceled`) and `documents.canceled_invoice` (same rights, the fresh read of a repeat, no lock, finds a deleted draft too); B698: `dispatch.send_offers_again`, job.assign live, the fresh read of a repeated send offers, no lock. A table only the API reads (`identity.invites`) gets RLS and no grant
  to `authenticated`. Tests act as it with
  `set_config('request.jwt.claims', ...)` + `set local role jovi_api`, and grant it usage on
  `extensions` so pgTAP still resolves
- Invoice email limits (B455): `documents.invoice_inbox` (`jovi_api`, rights as `documents.invoice`)
  answers a hash of the address a sent invoice went to, for the count per address. The hash can be
  guessed back: never log or answer it
- Not paid (B933): a done job with no `amount_cents` waits in `jobs.unpaid_closes`; `jobs.mark_paid_view` and `jobs.mark_paid` (`jovi_api`,
  job.close live) fill its money once. A read that sums done jobs asks `amount_cents is not null`; what is owed is `jobs.not_paid`
- Notes for next time (B866): `jobs.next_time_note`, `jobs.leave_next_time_note`, `jobs.remove_next_time_note` (`jovi_api`, rights live)
  are the only way to `jobs.next_time_notes`. The place of a note is its job: same customer and `jobs.same_address_key`. A copy keeps none
- The new look (B897, B901, B1004: `jobs.booked_ahead`, the same way, sums the jobs not finished yet): `jobs.left_today` (granted to no one, read by `jobs.board`) answers what done jobs left and the percents of the open
  ones: the API splits them, never SQL. `jobs.job_history` (`jovi_api`, job.view_all live) is the only door to `jobs.job_events` for the History tab, no GPS point.
  `jobs.offer_money` (B898, granted to no one, read by `dispatch.offer_card` while the offer is open) gives one tech their own percents only.
  `dispatch.undo_accept` (`jovi_api`, job.accept live) takes an accept back for 30 seconds: also `UNDO_ACCEPT_SECONDS`, change both.
  Only the person whose own event took the job (`jobs.took_job`): an assign by the office leaves the same offer answer
- A job's source (B1050): `jobs.set_lead_source` (`jovi_api`, `job.close`, own job or `job.view_all`) is the one write of a closed job
  that isn't its money. `jobs.edit_job` still refuses a closed job
- "Nice work" (B867): `jobs.job_thanks`, `jobs.give_thanks`, `jobs.my_thanks`, `jobs.thanks_seen` (`jovi_api`, rights live) are the
  only way to `jobs.thanks`. `jobs.erase_member_points` and `jobs.erase_customer_details` wipe the words
- Canceled and deleted invoices (B591): the status `canceled` stays in the database: `documents.invoice_answer` answers it as
  `replaced` with `canceled_at`, for older apps. A job can have more invoices: only a `draft`, `sent` or `paid` row not deleted is in the
  way of a new one, at most one a draft (`invoices_one_draft`), and "newer" is a higher version of the same number. Only a draft can get `deleted_at`. A draft can be gone once the job's lock is held: a new write
  reads it again and answers `not_found`. Unpaid (`documents.unpaid_invoices`) takes only `sent`
- Estimate email and page (B333): `messaging.estimate_email` and `messaging.estimate_page` (`jovi_api`, no caller,
  42501 with one) read a sent version through the door `jobs.estimate_for_customer`, the one place that says if
  it can still be decided or shown. The email goes to the saved address, also when a tech who added the job
  typed another. `jobs.estimate_inbox` (`jovi_api`, rights of the send) is its hash for the limits (B517), same
  care as `documents.invoice_inbox`. B533: the link carries that hash (`inbox`); `estimate_page` answers `closed`
  and `jobs.decide_estimate` `email_changed` once the saved email is another one, by the one rule
  `messaging.still_sent_to` (granted to no one; null, a link from before, is true).
- A failed invoice email (B451): `documents.settle_invoice_email` (`jovi_api`, no caller, queue) sets or
  clears `email_failed_at`; only the newest email (`last_email_id`) counts. The mark alone does
  not move `updated_at`, and a tech who added the job never reads it: both would tell whether the
  customer was known (B435). Lock order: job, then invoice. A notice's foreign key locks the job, so take
  `jobs.lock_for_notice` (granted to no one) before the invoice. The trigger on `platform.queue` only plans: it runs inside `claim_queue`, where an
  error stops the queue of every business
- The customer got no message that somebody is on the way (B686): `messaging.settle_on_the_way` (`jovi_api`, no
  caller) after each try, and `jobs.queue_on_the_way` at once with the move, write `messaging.untold_moves` through the
  door `messaging.mark_untold`; a told move keeps a row too, so a repeat
  that fails can't undo it. The trigger must never fail a move: what it checks stays inside its own `exception`
  block. `jobs.customer_not_told` reads the newest move (door `messaging.is_untold`); a tech who added the job
  always reads false (B435). All doors granted to no one
- A failed or outdated estimate email (B532): `messaging.settle_estimate_email` (`jovi_api`, no caller)
  marks as B451 does, through the door `jobs.mark_estimate_email`; the trigger on `platform.outbox` only plans.
  `messaging.estimate_email` writes: `jobs.claim_estimate_email` keeps whom the newest email goes to
  (`emailed_inbox`, a hash that can be guessed back: personal, cleared on erase). `jobs.resend_estimate`
  (`jovi_api`, rights of the send) queues an email only when a mark is there; both marks are read through
  `jobs.estimate_email_state`, never by a tech who added the job. Those columns alone do not move `updated_at`
- An email held back by the daily limit (B525): `messaging.hold_estimate_email` (door
  `jobs.hold_estimate_email`, granted to no one) and `documents.hold_invoice_email` (`jovi_api`, no caller) save
  `email_waits_until`, only on the newest email and never beside a failure. Reads answer it while it is
  ahead; a resend looks at the saved column, not the clock, and queues nothing. It alone does not
  move `updated_at`. `documents.invoice_to_email` answers `newer_email`: only the newest invoice email goes out
  B693: it also writes: a held email whose paid mark changed is swapped for a new one, through the door
  `documents.swap_held_email` (granted to no one), never one that may have gone out
- A done job's receipt or review request that waits, or a failed receipt (B692): `messaging.hold_receipt`,
  `messaging.mark_receipt_failed` and `messaging.hold_review_request` (`jovi_api`, no caller). A `messaging.receipt_sends`
  row has one outcome: sent, waits or failed; sent is final, a hold after a failure (run again) waits. `messaging.done_job_emails` (read by `jobs.job_detail`)
  and the trigger `receipt_gave_up` on `platform.outbox` (catches its own errors, but not a statement timeout) ask the facts of the sends if there is still
  something to send; both granted to no one. A new reason to skip one of these emails goes into those facts
- The owner sends the receipt (B717): `messaging.ask_receipt` and `messaging.receipt_state` (`jovi_api`,
  job.change_amount_after_close and customer.view live). An ask clears the row's outcome; until it has a new one a
  second ask writes nothing, for a day. It answers a hash of the address for the limits: never log it
- Paid features (B677): `billing.take` and `billing.give_back` (`jovi_api`) are the only way to count a paid
  call. Who has what is only in `billing.rules_of`. Lock order: key row, person row, month row, day row. The day row is one
  for every business, so never call them inside a longer transaction. A new business gets its plan by the
  trigger `start_plan`. pg_cron `delete-old-usage-keys` (`23 4 * * *`) deletes keys after 35 days
- The switch and the number a day (B679): change them only with `billing.set_feature`, granted to no one (runbook in
  `infra/README.md`), or there is no history. `billing.admin_changes` is that history, append-only for the owner too; no
  role reads it. `take_at` writes one `PaidFeatureDayFull` a day per feature (`usage_days.full_at`)
- The admin door (B680, ADR 0025): `platform.is_admin()` and `platform.check_admin(session_id)` (`jovi_api`). Every
  admin function calls `check_admin` first, with the session id of the token (`asAdmin` in the API gives it). It
  reads the 2-step code from Auth's own `mfa_amr_claims` (`updated_at`, not `created_at`), `mfa_factors` (only the
  device of this session's code, `sessions.factor_id`) and `sessions.aal`, and raises 42501 `not_admin` (a banned login too) or
  `second_step_needed`. Rows of `platform.admins` only by hand
- The admin page's functions `billing.admin_*` (B681, `jovi_api`): a write locks only the business's row in `business_plans`, answers outcomes (an error
  would print the reason), and writes its history row and one `AdminChangeSaved` per admin through `billing.save_admin_change`.
  A change for everyone (B848: `admin_set_plan`, `admin_set_switch`) locks only its row in `plans` or `features`, and its events go on the
  oldest business (`billing.tell_admins`): never name that one. `billing.admin_change_email` and `billing.admin_emails` are for no caller. Login emails of admins come from `identity.admin_login_email`:
  `identity.user_login_of` needs an `identity.users` row, which an admin may not have
- An admin's login email before it changed (B853): `platform.admin_old_emails`, admins only, written and dropped by triggers on `identity.user_logins`, read only
  through `platform.admin_old_email` (30 days), deleted daily by `platform.delete_admin_old_emails`, which has the 30 days too: change both. `tell_admins` adds one event with `toOld` for it. All granted to no one
- A feature of kind `counts` (emails, photos) goes over its month number and is still counted (B684): `take` never
  answers `limit_reached` for it
- One person's number a day (B734): `billing.features.person_day_limit`, counted in `platform.rate_limit_counters`
  under `billing.person_day_key`. `platform.give_back_rate_limit` takes one hit back. Both granted to no one
- `dispatch.send_offers(business, job, techs, only_who)` (B501, `jovi_api`): `free` or `taking_offers`
  skips techs and answers `skipped` with a reason; null refuses the list. An unlisted tech who takes
  no offers is named only with `job.view_all`
- `dispatch.techs_free_at(business, starts, minutes)` (B499, `jovi_api`, live `job.assign`): who is free before
  a job exists. It gives `jobs.tech_busy_job_ids_at` the all-zero UUID: a null job makes everyone look free
- A new business table needs fixture rows of business A and B in `tests/business_isolation.sql`;
  that file then checks its RLS, grants and isolation by itself
- `identity.custom_access_token_hook` puts `businesses` (business id -> permission keys) into each
  access token, one entry per active membership; the API checks actions with it. Only `supabase_auth_admin` may run it. Turn it on in
  the project's Auth Hooks settings (hosted) or `supabase/config.jsonc` (local, B246)
- `identity.users.phone` is a contact phone in V0 (B132, ADR 0020 choice 6): optional, E.164
  when set, not unique, never a login or proof. The B33 unique index and B36 triggers (match,
  follow and clear the verified auth phone) were dropped by `20261219183100_contact_phone_only`;
  they come back for verified phones with SMS login (V1). Fixtures may insert any phone or none
- `identity.disable_member` (B29, B117) deletes the person's `auth.sessions` and
  `auth.refresh_tokens` (stubbed like Supabase's) only when no other active business is left.
  It locks all the person's memberships first, so two owners at once can't both keep them.
  Same check on the first hosted project: the function owner may delete there
- `identity.disable_member` also sends the tech's accepted jobs in that business back to new
  through `dispatch.unassign_not_started` (B256, door granted to no one, uses `jobs.take_back`);
  on the way and arrived jobs stay. The tech is not told
- It first closes the tech's offers still waiting in that business as `taken` through
  `dispatch.close_open_offers` (B261, door granted to no one); `send_offers` reopens only
  `taken` offers, so a re-enabled tech can be offered the job again. Nobody is told
- The B117 session rule lives in the door `identity.end_sessions_if_no_business(person)` (B116,
  granted to no one); lock the person's memberships before calling it. A person leaving
  (`identity.leave_business`, B116, `jovi_api`, person = `auth.uid()`) soft deletes their own
  membership, then runs the same three doors as turn off. It holds an advisory lock on the
  business so two co-managers can't both pass the `last_manager` check
- Web "Stay logged in" (B118): `identity.remember_web_session` sets `auth.sessions.not_after` to
  log in + `interval '720 hours'` (only earlier, never later; hours, as days follow DST) and
  `identity.web_session_ends_at(session_id, user_id)` reads that user's; both
  `plpgsql`, granted only to `jovi_api`. `not_after` is the API's only write into `auth` (log out
  goes through GoTrue). Undocumented GoTrue column: check it on the first hosted project (B107)
- Removing a person (`identity.users.deleted_at` set, B46) ends their sessions the same way. The
  access token they already hold stays valid until it expires (at most an hour); live RLS
  (`my_business_ids`, `can`) already blocks it. `identity.users` has no `business_id`, so its
  trigger `identity.audit_user_change` writes one audit row per business the person is on (the
  API must not record them again). A remove flow sets `deleted_at` before removing memberships
- Realtime (B122): only `jobs.board_changes` is in `supabase_realtime`, one row per business
  bumped by trigger `signal_board_change` on `jobs.jobs` (soft delete too) and, for Today (B413,
  B420), on `ledger.fix_requests`, `ledger.settlements`, `dispatch.availability`,
  `dispatch.job_offers`, `identity.memberships` and `identity.businesses` (only the columns the
  board reads). Never publish a table with personal columns: Realtime sends whole rows past the
  Data API (ADR 0011)
- Signals run at commit (B420: `constraint trigger ... deferrable initially deferred`), and
  one transaction writes the row once (the `where` in both signal functions), so the one signal row
  is the last lock a transaction takes. At once, two writers deadlock through it; written twice,
  Postgres checks the foreign key again and waits on the business row. Make a new signal trigger
  the same way, with one of the two functions. A pgTAP test that reads a signal, or a test or
  migration that writes one of these tables and then alters or truncates it in the same
  transaction, starts with `set constraints all immediate;` (else "pending trigger events")
- Job statuses (B14): a trigger on `jobs.jobs` allows only the legal order (`jobs.is_legal_move`,
  23514 otherwise) and writes a `jobs.job_events` row per change (append-only). Test fixtures
  that need a done job walk it there (accepted, on_the_way, arrived, done), never jump. The one
  jump is an early close (B508), only inside `jobs.close_job_as` through the mark `jobs.closing_early` (B843, below)
- Close (B16): `jobs.close_view` locks the job and gives the percents (job, tech, business
  default; B65 `jobs.set_job_percent` also locks the job), the API splits, then
  `jobs.close_job` saves money, part lines (`jobs.job_parts`) and the tech's move through the
  ledger door `ledger.record_job_close`. The split preview (B90) runs the same checks through
  `ledger.close_preview_view` -> `jobs.close_peek`, with no row lock and no write, so a preview
  never blocks a close. `ledger.entries` is append-only (trigger + grants), one
  `job` move per job. Money routes claim their key with `platform.claim_idempotency_key` in the
  same transaction. Ids in fixtures like `...0040a1` fail the API's zod `z.uuid()`: smoke the
  repo against a local DB with real v4 ids
- Core and door (B662, ADR 0024): `dispatch.accept_offer`, `jobs.move_status`, `dispatch.hand_back`,
  `jobs.close_view` and `jobs.close_job` only check the action, then call their core, the same name with `_as`, which takes the
  person. What a job shows has cores too (`jobs.sees_customer_as`, `job_answer_as`, `contact_seen_as`,
  `customer_id_seen_as`, `typed_contacts_as`). Change the rule in the core. Inside a core never read
  `auth.uid()` or `platform.can`: use the person and `platform.person_can`. A core calls
  `platform.act_as(person)` before its first write and `platform.stop_acting()` before it answers. A new
  core starts with `platform.need_person(person)` (22004 on null), else null counts as the caller or as the
  holder of a job with no tech. The audit log, job events and ledger lines read `platform.acting_user_id()`. It is a table, not a setting: any
  role can set a setting. All granted to no one
- A copy of another business's job (B661, ADR 0026): `jobs.jobs.is_copy`, its pair in `dispatch.passes`. Every write of a
  copy or its place is refused (`JV409`, `passed_job`) but between `jobs.start_copying(id)` and `jobs.stop_copying()` (a table, granted to no one), or for the exact values of an erase, with its mark open;
  estimates, invoices and receipts of it always. Its customer has `customers.passed`: in no list, no search, not in the unique
  phone index (`on conflict (business_id, phone) where deleted_at is null and not passed`). `passed_customers.sql` sorts
  every function that reads `customers.customers`: a new one fails there. The sender's rows change as the outside person
  (`platform.act_as`), so its log never names the receiver. Doors for `jovi_api`: `dispatch.make_pass_code` (no caller, no route
  yet), `look_at_pass`, `take_pass`, `taken_pass`; `take_pass` locks the receiver's business, person, sender's job, then the copy
- Never open a guard by a setting plus `current_user` (B661): any role can set a setting, and inside a definer function `current_user`
  is the owner whoever set it, so a granted door walks through. Use a mark (B843): `platform.open_mark(name, id)` right before the one write, `platform.close_mark(name)`
  right after, no exception handler between, and the guard asks `platform.mark_is_open(name, id)`. All granted to no one, so the guard is a
  definer when a role may do the write. Null id only for a write of many rows
- Who may close as done from where (B508) is only `jobs.can_close_done` (arrived; accepted or on the
  way with `job.view_all`). Whether a done close plans the review request is only
  `jobs.close_tells_customer` (from arrived). Both granted to no one
- Sweeps (B22, B23): a function with no caller check. `messaging.alert_unanswered_offers` alerts
  owners of an offered job nobody took in `OFFER_ALERT_MINUTES`; `messaging.remind_scheduled_jobs`
  reminds a tech `JOB_REMINDER_MINUTES` before a scheduled job. pg_cron runs them every minute
  through owner wrappers (B93, below); they keep their `jovi_api` grant for the pgTAP tests (run
  as `jovi_api` with `request.jwt.claims` empty). The sweeps read `jobs.jobs` directly (no person, one query; the
  B22 pattern) and check techs with `identity.accepter_ids` so a disabled tech gets nothing
- Quiet hours (B75): senders answer each new row with `push` (`messaging.sent_answer` ->
  `should_push`: outside the person's `messaging.quiet_hours` in the business time zone, or the
  job is urgent via the door `jobs.is_urgent`). The row is always written; the API skips the
  push. A new sender uses `sent_answer`. `dispatch.send_offers` skips techs with
  `dispatch.availability.available = false` and refuses picked ones (`unavailable`)
- pg_cron (B68, ADR 0018): `delete-old-idempotency-keys` (`17 * * * *`) runs
  `platform.delete_old_idempotency_keys()` as the owner, granted to no one.
  `alert-unanswered-offers` and `remind-scheduled-jobs` (`* * * * *`, B93) run
  `messaging.sweep_offer_alerts()` / `sweep_job_reminders()`: each new row with `push` gets one
  `NotificationSaved` outbox row (`messaging.queue_pushes` inserts into `platform.outbox`
  directly: `platform.add_event` needs a member caller, a cron job has none); the API pushes.
  `clean-outbox-and-queue` (`41 3 * * *`, B188) runs `platform.clean_outbox_and_queue()`: deletes
  `delivered` outbox and `done` / `dropped` (B225) queue rows older than 7 days, `failed` /
  `parked` rows 30 days after their last try (`next_try_at` / `run_at`, B221), and logs the counts
  of the `failed`, `parked` and `dropped` (B248) rows that stay as one warning (counts only). Ops re-runs one stuck row as the owner
  with `platform.rerun_event(id)` / `platform.rerun_queue_item(id)` (true when re-run; no app
  role). `check-monthly-stats` (`53 4 * * *`, B177) runs
  `analytics.check_monthly_stats()`: compares `analytics.monthly_stats` with live sums, rewrites
  drifted months and logs one counts-only warning. `clean-storage` (`29 5 * * *`, B174) runs
  `files.enqueue_storage_cleanup()`: one system `files.clean_storage` queue item per live business
  (kind has no `queue_kinds` row); the API handler reads `files.stale_files` and removes through
  the Storage API with the secret key (never by deleting `storage.objects`), then
  `files.mark_files_removed`. Receipt photos go only 30 days after the receipt was deleted; kept
  receipts' photos stay. Invoice PDFs go the night after the customer was erased (B410). `plan-evening-summaries` (`47 * * * *`, B294) runs
  `messaging.plan_evening_summaries()`: one system `messaging.evening_summary` item per live
  business for its next 19:00 local (`run_at` exact, DST safe); the handler runs
  `messaging.evening_summary` (`jovi_api`, door `jobs.day_summary` granted to no one, day marked
  in `messaging.evening_summaries`) and pushes the words. `give-up-exports` (`7-57/10 * * * *`, B173)
  runs `analytics.give_up_exports()`: `building` exports past 60 minutes become `failed`, filters
  cleared (a parked or dropped item never ends them). `erase-closed-outside-techs` (`11 4 * * *`, B714)
  runs `identity.erase_closed_outside_techs(500)`, granted to no one: 30 days after a business closed, its
  outside techs are erased as a removal by hand does. One that fails leaves a warning (ids and SQLSTATE) and is tried
  again the next night, the others go on. One-off timed sends are queue items, not cron
  jobs (B201): SQL inserts into `platform.queue` directly (no requester, no `queue_kinds` row) with
  `run_at` as the schedule. Remove a job with `cron.unschedule(name)` (stubbed). Jobs are made in
  migrations with `cron.schedule(name, ...)` (replaces by name, safe to repeat). Plain Postgres
  can't load pg_cron, so `scripts/db/supabase-stub.sql` makes a small `cron` schema and the
  migration enables the extension only when there is no `cron` schema. Tests can't see the real
  scheduler: after `db-migrate` reaches dev, check `select * from cron.job` there
- Job search (B24): `jobs.search_jobs` scopes each business by live actions (`my_business_ids_with`
  once per call, not `can()` per row). Customer text goes through the door `customers.search_ids`,
  granted to no one. A new definer function granted to `jovi_api` must join the list in
  `tests/business_isolation.sql`
- Its quote and notes (B580): `quoted_price_cents` of an open job needs `job.view_all` in its business; `notes`
  also needs `customer.view`, and comes only when one `customer` is asked (it can hold a gate code). A tech gets neither
- The customers list (B1002): `customers.list` finds, sorts and pages, and `customers.filtered_ids` applies the filters. `customers.search` only
  calls it for an API of the release before: drop it in a later migration. Kept mixes of Jobs and Customers share
  `jobs.saved_filters`, apart by `page`
- The customers list by last job (B580): `customers.list` reads the door
  `jobs.customer_last_start` (granted to no one) for every match before it cuts a page. It and
  `jobs.customer_last_job` must give the same start (`jobs.shown_start`): change them together
- An estimate write checks what the person saw (B486): `jobs.edit_estimate` and `jobs.send_estimate`
  take `seen_at` like `jobs.decide_estimate_by_hand` (B417), compared under the job's lock: another
  `updated_at` answers `estimate_changed`, null skips the check. The same for
  `documents.edit_invoice` and `documents.send_invoice` (B570), with `invoice_changed`
- Jobs to settle (B669): `ledger.jobs_to_settle` (`jovi_api`, balance.view_all live; customers only with
  job.close) reads the open entries as `ledger.balances` does, unpaid through `documents.unpaid_sent`, the
  rows through `jobs.money_rows` and who owns through `identity.owner_ids`, all three granted to no one
- Own job before the lock (B553): `jobs.move_status_as`, `jobs.close_check_as` and `jobs.estimate_job` have the
  own-job rule in the `where` of the lock. Keep it there when you replace one
- Who sees a job's customer (B433): only `jobs.sees_customer(job, see_customers)`, granted to no one:
  `customer.view` in its business, or the caller's own job while accepted, on the way or arrived;
  never after the close. `see_customers` is `platform.my_business_ids_with('customer.view')`, read
  once per call. A new read or answer with a name, phone, address, note or custom field asks it, or
  goes through `jobs.matching_jobs`, `jobs.job_answer` or `jobs.estimate_note_shown`. Only the write
  `jobs.save_customer_email` keeps 24 hours
- A customer's saved email (B496): without `job.create`, `jobs.save_customer_email` only fills an empty one and
  always answers `saved`, so nobody learns there was one. A new way to save it for a tech uses the door
  `customers.fill_email`, never `customers.set_email`. Who typed it (B596) is `customers.email_added_by` (granted
  to no one), from `audit.log`: a rename of `customers.customers.email` or `jobs.tech_adds.filled` changes it too.
  Office or tech is asked of their newest membership, live or ended (`identity.last_role_can`, B699, display only,
  granted to no one): `platform.person_can` says no for everyone who left
- A job a tech added (B435): `jobs.add_own_job`, `jobs.undo_own_job` (`jovi_api`, `job.add_own` live) and
  `messaging.tell_job_added` (no caller, queue). `jobs.tech_adds` (no grant) keeps what they typed. Nothing
  the adder reads may tell that the business knew the phone: `jobs.my_typed_contacts` is the rule, granted
  to no one. A new answer with a customer's name, email or id asks `jobs.contact_seen` or
  `jobs.customer_id_seen`; one that differs by a saved value (like "no email") asks it too. A new personal
  value on an added job joins `jobs.remove_added_job`. Lock order: job, customer
  (`customers.lock_customer`), then `jobs.tech_adds`. `customers.erase` goes the other way (customer,
  then jobs): safe only because it refuses open jobs, and an undo takes only an open one. The undo reads
  `jobs.tech_adds` before the job's lock, so only the adder can hold it through undo, and again after (B514).
  `jobs.is_own_note` (B601, granted to no one) reads `audit.log`: a rename of `jobs.jobs.notes` changes it too
- Edit a customer (B503): `customers.edit` (`jovi_api`, `customer.edit` and `customer.view` live). A new
  way to save a customer's fields for the owner calls the door `jobs.keep_saved_customer` (granted to no
  one) after the write, or a tech's undo of an add takes the saved value back or refills an old typed one
  (`jobs.tech_adds.owner_saved`: the fields the owner saved after that add)
- Jobs table (B371): `jobs.jobs_table` (`jovi_api`, job.view_all live). It and `jobs.search_jobs`
  read one filter, `jobs.matching_jobs`, and one row, `jobs.list_row`: a new filter or a "who sees
  what" change goes there. When a job is late or needs the owner is only in `jobs.late_since` and
  `jobs.needs_you` (they take the moment; reuse them, B375); the 60 minutes on the way also stand in
  `jobs.stuck_since`, `jobs_table.sql` keeps them equal. All granted to no one, like
  `identity.member_phone`, which keeps the erase and rejoin rule of `identity.member_name`
- Unpaid (B564): what it is stands only in the door `documents.unpaid_invoices` (a sent version not marked paid,
  at most one per job by `invoices_one_unpaid`). Who may know is `jobs.my_unpaid_invoices` (`job.close` live).
  Both granted to no one; a list calls it once, in a materialized CTE, never per job. `with_unpaid` false
  (an older app) keeps the reasons, groups and money as before. Unpaid is place 2 with `days_ago` 1:
  never renumber the places, a cursor may cross a deploy
- Estimate waiting (B594): `jobs.jobs_table` with `waiting_of_last` lists the jobs `jobs.last_estimates` (granted to
  no one, shared with Insights) calls waiting, only with `job.close` live. Null must read no estimate: a null
  `limit` reads them all
- A tech's own pay (B459): `analytics.own_month` and `analytics.own_week` (`jovi_api`,
  `balance.view_own` live through `analytics.may_read_own_pay`, the tech is always `auth.uid()`). Sums
  from `own_month_on` and `own_week_on`, which take `today` for the tests. They read
  `jobs.closed_by_tech_in`: the same filter and money as `jobs.closed_rows_in`, keep them in step
- Today (B375): `jobs.board` answers `jobs.board_at` plus `jobs.today_at` (needs you, techs now,
  totals; both take the moment). Questions and balances show only with `balance.view_all` and
  `balance.view_own`, through the doors `ledger.open_questions` and `ledger.open_balances` (the sum,
  jobs and last settle-up of `ledger.balances` in one pass, `today_api.sql` keeps them equal);
  `identity.settle_up_weekday` and `dispatch.is_available` are doors too, all granted to no one.
  `unpaid` (B590) is `jobs.unpaid_waiting`: done jobs' invoices sent over 7 business days ago (`UNPAID_NEW_DAYS`),
  null without `job.close`. Never a `needs_you` reason: an installed app fails on one it doesn't know
- Tax rate (B487): `identity.businesses.tax_basis_points` is what a new job's or estimate's form starts with, and an
  invoice for an open job with no rate of its own (`identity.saved_tax_rate`). A saved job, estimate or invoice keeps its own
- Tax on a job (B718): a price never has the tax in it. `jobs.jobs` keeps `tax_basis_points`, and from the close `tax_cents`
  and who kept it (`tech_shares_tax`, the business's setting that day: a later change or fix never moves it). The shares still
  add up to the price; `jobs.tech_move_cents` is the one place that adds the tax to the tech's ledger move. An approved
  estimate sets the price (its subtotal) and the rate
- Tax in lists and sums (B721): a job answers `tax_cents` next to `amount_cents` (0 on a done job with none, null on an open or
  canceled one), and a sum of what came in has it. Who may not see the amount or percent there gets null. The month's tax is
  `jobs.tax_in`, granted to no one
- Setup answers (B537): `identity.businesses.trade` (the first one stays, unless it was `other`; only
  `identity.create_business` writes it) and `works_alone` (`identity.update_business`), null when not
  known. `analytics.get_started_needed` (`jovi_api`) is `analytics.get_started` without the two steps
  about techs while `works_alone` and no tech was ever invited; older apps need all 5 from the old one
- Cross-module doors (definer, granted to no one; only the named caller runs them). Month
  breakdowns by job type (B238, plain `sql`): `jobs.latest_job_types` maps each type version to its newest
  (`replaced_by` walked), so a renamed type is one row under its current name. Month by area (B242):
  `jobs.done_areas_in` (area = city, else ZIP), same filter as `jobs.done_in`: keep them in step. Customer
  erase (B59): `jobs.customer_has_open_job`, `jobs.erase_customer_details`,
  `jobs.customer_job_ids`, `platform.forget_answers` (sets stored answers that hold the ids to
  null, so a replay gets `reused`). A new table or answer with a customer's details must join it
- Re-erase after restore (B230): `customers.erase` lists the customer in
  `platform.erased_customers` (ids and time, append-only, RLS on, no grant). After any restore the
  owner runs `platform.re_erase()` (via `scripts/restore/erased.sh apply`), which calls the door
  `customers.re_erase`; all three granted to no one. It first cancels the customer's open jobs through the
  door `jobs.end_open_jobs` (B742: by no one, at the listed time, nobody is told). A new personal column must join both
  `customers.erase` and `customers.re_erase`
- Member erase (B232): `identity.erase_member` (`jovi_api`, `team.erase` checked live) erases one
  person in one business: points through the door `jobs.erase_member_points(business, person)`
  (granted to no one), the fix request note, picks and quiet hours there, then lists them in
  `identity.erased_members` (ids, time and `login_wiped`, append-only, RLS on, no grant, no audit
  trigger).
  `identity.member_name` answers null for a listed person, so every name reader shows no name.
  Identity fields, login and auth phone go only when no other live membership is left. A new
  personal column of a person must join `identity.erase_member`. Rejoin (B284): an erased person
  live elsewhere may be invited and join again; `member_name` then answers the name (old rows
  too) while a membership made after their newest erase exists. Erase again appends a row (key
  `(business_id, user_id, erased_at)`); a retry is the newest erase at or after the newest
  membership with none live. `join_invite` takes the same per-person membership lock as
  `erase_member` (before the invite row), so a join and an erase never run side by side
- Delete my account (B323): the erase steps live in the door `identity.erase_member_data(business,
  person, at, as_of)` (granted to no one; `as_of` only in the replay); `erase_member` and `identity.delete_my_account` (`jovi_api`,
  person = `auth.uid()`) both run it. The delete reads blocks through `identity.account_deletion`
  (granted to no one; `my_account_deletion` is the caller's door), closes a sole owner's business
  (soft delete, `business.close`), then erases every business not already erased and wipes the
  login. Read and delete share one block rule (`account_deletion`): the delete never checks on its
  own. Every identity step writes only what is left, so a retry still cleans. A first
  write for a person inserts their `identity.users` row `on conflict do nothing`, then locks it
  (B363): a lock on a missing row waits for nothing. A new personal value
  of a person (invites included) must join `erase_member_data` or `identity.erase_account_data`
  (the identity-wide steps, granted to no one; the delete runs it)
- Emailed code before the delete (B391): `jovi_api` runs only `identity.delete_my_account(code_ok)`.
  The API checks the `account_delete` code in the same transaction; anything but true answers
  `code_invalid`, unless the account is already deleted. `delete_my_account()` is granted to no one
- Re-erase people after restore (B357): the delete lists the account in
  `identity.deleted_accounts` (id and time, no business, append-only, RLS on, no grant).
  `platform.re_erase()` replays customers, then `identity.erased_members` in time order through
  `identity.re_erase_member` (skips a rejoin after the erase, writes nothing when clean), then
  deleted accounts through `identity.re_erase_account` (`erase_account_data` plus
  `erase_member_data` in each live membership); both granted to no one, and both also clear an auth
  login without a user row (B412). `erased.sh export <dir>`
  and `apply <db> <dir>` carry the lists as CSVs
- Close again after restore (B386): `delete_my_account` closes through `identity.close_business`,
  which lists the business in `identity.closed_businesses` (id and time, append-only, RLS on, no
  grant). `platform.re_erase_counts()` replays closes and member erases together in time order and
  answers each kind apart (`platform.re_erase()` is the sum); all granted to no one. A replay reads
  open invites as they were at the erase. A new way to close a business goes through
  `close_business`; an undo must take it off the replay
- Login wiped (B412): `erase_member_data` saves in `erased_members.login_wiped` if the erase took the
  login; null is an erase from before B412. Live erase and replay ask one rule,
  `identity.wipes_login`: the saved answer first (true: unless a newer live membership), else
  `identity.is_last_business`. The login steps are `identity.erase_login`: a new login value of a
  person joins it, `re_erase_member`, `restore-check.mjs` and `erased.sh`. All granted to no one
- Team list (B114): `identity.team_members` reads open jobs through the door
  `jobs.open_job_counts` (granted to no one). Resend and cancel mark the old invite `deleted_at`,
  the same mark as replaced, so `join_invite` answers `expired` for both
- Invites by email (B477): an invite has one contact, `phone` or `email`. What closes or
  clears an invite by phone does it by login email too
- Past members (B305): `identity.past_members` (`jovi_api`, `team.erase` live) lists people whose
  newest membership ended by leaving: an erase of a live membership ends it at its own
  `erased_at`, so that equality marks it erased-not-left. Jobs through the door
  `jobs.tech_job_counts` (any status, granted to no one)
- Outside techs (B652, ADR 0024): `identity.users.has_login` false means no login, and it never changes.
  Only a person with a login has a `login_id`, and that is the key to `auth.users`. Their name and
  phone are only in `identity.outside_techs` (RLS on, no policy; `identity.list_outside_techs`,
  `edit_outside_tech`, `remove_outside_tech` for `jovi_api`, each right live). Read a name with
  `identity.member_name`, never from `identity.users`. They are in no list built from memberships, and
  `messaging.record` writes them no notice. New ones come only from `identity.outside_tech_to_send`,
  granted to no one: it checks no right, so its caller must.
  They can't be a member (B714): `memberships_login_fkey` refuses them (23503) for every role. A business
  closed for 30 days loses their names and phones (cron above). The time counts from `businesses.deleted_at`,
  so an undo of a close sets it to null, which stops the timer. After a restore that is not enough:
  `identity.closed_businesses` still lists the first close, and `platform.re_erase()` closes the business again at
  that time. The undo (B387) must take the close off the replay too
- Job links (B653, ADR 0024): `dispatch.job_links` is one row per link, the token only as SHA-256 (RLS on, no
  policy; `dispatch.send_link`, `renew_link`, their `_again` for a repeat of a key, `job_links_of` and `stop_link`
  for `jovi_api`, rights live). The offer decides: write `job_offers.answer` and the trigger `end_links_with_offer`
  ends the working link, after the job's `tech_id` is written (it tells `someone_else` from `stopped`). Never end a
  link by hand, but for a reason the offer can't tell (`ran_out`, `replaced`): then the link goes first. Lock order: phone, person,
  job, offer, link. After closing an offer with no accept call `dispatch.need_tech_again`. `ended_at` null does not mean open:
  the timer can be a minute late, so check `ends_at` too (null: accepted). The newest link of a person is the
  highest id, not `created_at` (a send that waited started earlier). `end-old-job-links` (`* * * * *`) runs `dispatch.end_old_links(200)`
- The page of a job link (B654): `dispatch.job_link_page`, `accept_job_link` and `decline_job_link` (`jovi_api`, no
  caller, 42501 with one; only SHA-256 hashes come in). What a link shows is decided only in `dispatch.link_view`, granted
  to no one: add facts there, never in the HTML. `accepted_at` and `job_percent_before` of a link are what Accept left;
  `end_links_with_offer` puts the percent back when the job leaves them, and `renew_link` copies both. A wrong try is an
  answer, never an exception, or it is not counted
- The job behind a link (B655): `dispatch.move_job_link` and `give_back_job_link`, same rules. Every press goes through
  `dispatch.hold_link` (find, hold the person and the job, read again), then calls a core with the link's person; what
  the core did is read from `link_view`. The customer, address, note and price come only from `jobs.held_job_as`: null
  unless that person holds the open job
- The close behind a link (B656): `dispatch.close_view_job_link` (holds the job, writes nothing) and `close_job_link`,
  same rules. The money of a closed job comes only from `jobs.closed_money_as`, for whoever did it: a new key there must
  never be text a person typed. `link_view` ends a link 720 hours after `closed_at`
- A link for anyone (B663): `dispatch.open_links` and `dispatch.link_asks`, apart from `job_links` (no person, no offer).
  An ask never looks its number up, not even in the other asks: only the owner's list (`dispatch.job_asks`, by the door
  `identity.known_phones`) may tell whom the business knows. What it shows is decided only in `dispatch.open_link_view`,
  with the keys of `link_view`. A stranger's press locks only the open link, so every end of one must write its row: the
  trigger `end_open_links` on `jobs.job_events` does. Asks are locked last, by id. `tidy-open-links` (`*/10 * * * *`)
  deletes asks 168 hours after `ended_at`, the first end
- SMS login (B42): `identity.sms_codes`, `identity.sms_verify_attempts` and
  `identity.login_emails` have no `business_id` (a login has none): RLS on, no policy, no table
  grant to anyone: `jovi_api` uses only the `identity.sms_*` and login email definer
  functions (ADR 0014). `identity.user_id_by_phone` reads
  `auth.users` (a person who only logged in has no `identity.users` row)
- Email login (B132): `identity.email_codes`, `identity.email_verify_attempts` (same shape and
  advisory lock as the SMS tables; a row with no `code_hmac` counts a request that sent no code;
  the address cap and resend wait count per purpose, the IP and day caps all codes, B411)
  and `identity.user_logins` (proven login email, Argon2id hash): RLS on, no policy, no grant.
  `jovi_api` uses only `identity.email_*`, `user_login_by_email`, `sign_up_account` (person,
  login and `sign_up` login row in one call) and `password_reset_save`
- Login log (B229, Edan #130): `audit.login_events` (user id, method, time; no business, no
  values), one row per minted session through `audit.record_login` (definer, only `jovi_api`).
  RLS on, no policy, no grant; append-only by trigger, the owner too. No device id yet
- Shared rate limits (B178): `platform.rate_limit_counters` (unlogged, global, keys as HMAC;
  RLS on, no policy, no grant). `jovi_api` runs only `platform.take_rate_limits_wait` (1 to 4
  checks, all or nothing, the database clock decides windows; answers the full check and the ms
  left, B223) and the old `platform.take_rate_limits`, now a security invoker wrapper for rolling deploys. pg_cron `delete-old-rate-limits`
  (`*/10 * * * *`) runs `platform.delete_old_rate_limits()` as the owner, granted to no one
- Waiting is not failing (B467): `platform.event_later` and `platform.queue_later` (`jovi_api`) move
  a waiting row to a time at most 25 hours ahead and give its try back (an email over the daily cap).
  Rows of one business for the same time go 20 seconds apart, at most 100 places (B526)
- `platform.email_cap_owner` (B526, `jovi_api`): the owner longest in the business, else the business id.
  Only for the key of the daily email count, never logged or answered
- Files (B170): `files.attachments` (RLS on, no policy, no grant; `jovi_api` uses
  `files.start_upload`, `finish_upload`, `read_target`, `job_attachments`). Who sees a job's files
  is the door `jobs.file_access` (`all` with `job.view_all`, `own` on the tech's active job).
  Storage RLS on `storage.objects` (insert, select; no update or delete) runs `files.may_upload`
  and `files.may_read` (B173: `analytics.may_read_export` on `exports`, B410: `documents.may_read_invoice` on `invoices`, select only), the only
  definer functions granted to `authenticated` (a boolean about the caller). B202: `start_upload` takes the API's pending caps (per job, per person, hours) and
  counts under an advisory lock; the same pending id again is never capped. The first four buckets are
  one `insert ... on conflict (id) do update` ending in `;` at a line end (a db test reruns it).
  `scripts/db/supabase-stub.sql` holds a small `storage` schema. Hosted check after `db-migrate`
  reaches dev: the migration role may insert `storage.buckets` and create policies on
  `storage.objects`, the definer owner reads `storage.objects`, and a too-big upload is refused
- Real databases get migrations only through CI: `.github/workflows/db-migrate.yml` (develop ->
  dev, or by hand), then `scripts/db-smoke.mjs` checks history, `jovi_api`, RLS and the keys
- Restore test: `restore-test.yml` restores a dump of dev monthly and checks it
  (`scripts/restore/`, `pnpm test:restore`). A new schema is counted on its own; a new role in a
  migration must also be made in `scripts/restore/restore.sh` (roles are not in the dump)
- Imported jobs (B855, `jobs.imports`): `done`, `import_id` set, `tech_id` null, noon of their day, `start_at` null in reads,
  shares null when the file doesn't say. A new read of done jobs says what it does with them: never sum an unknown share
  as 0 (`kept_unknown_jobs`), never show a time, no ledger, event or email. `jobs.undo_import` takes them back
- Exit plan (B181): a new Supabase-only part (`auth.*`, `storage.*`, `cron.*`, `vault.*`,
  `net.http_*`, a Supabase role, an extension, the `supabase_realtime` publication) needs an entry
  in `scripts/db/supabase-only.json`, a stub line and a line in `infra/README.md` "Leaving
  Supabase"; CI job `exit-plan` (`scripts/exit-plan.sh`, `node scripts/exit-plan.mjs`) fails
  otherwise. A new Supabase role also needs a line in `scripts/restore/restore.sh`, like any role
- Use the `db-migration` skill. Standards: `@agent-os/standards/database/`
- The Supabase MCP in `.mcp.json` is read-only and pinned to the dev project
  (`project_ref=qbbfltwnejburxhmteck`), so agents can never reach staging or prod
- What a notice says about its job (B886): `messaging.notice_facts` (`jovi_api`, the caller's own notice only) for a
  push, and `job` in `messaging.notifications_page`, both from `messaging.job_facts` (granted to no one). Null
  when `jobs.title_seen_by_caller` is; a tech is named only with job.view_all. Never the customer, street or money
