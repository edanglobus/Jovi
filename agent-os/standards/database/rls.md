# Row Level Security

- RLS on every table, no exceptions. Policy:
  `business_id = any ((select platform.my_business_ids())::uuid[])` (the caller's active
  memberships, read live; none = no rows). Actions in the row's business:
  `platform.can(business_id, key)`. Never a session or token business (ADR 0010). On big tables
  (jobs, ledger, customers, offers) use the list once per query instead:
  `business_id = any ((select platform.my_business_ids_with(key))::uuid[])`; `can()` runs per row
- A person can be in many businesses. Money (balances, ledger, settlements) is always grouped
  and shown per business, never added across businesses
- Tables with no `business_id`, on purpose: `identity.businesses` (policy on `id`),
  `identity.users` (self, or `team.manage` over members) and global catalogs like
  `identity.permissions` (read-only for everyone signed in), and `audit.columns` (RLS on, no
  policy, no one reads it), and the SMS login tables `identity.sms_codes`,
  `identity.sms_verify_attempts`, `identity.login_emails` (B42: a login has no business yet; RLS
  on, no policy, no table grant; `jovi_api` uses definer functions only), and
  `platform.rate_limit_counters` (B178: a limit is per person or address across businesses;
  keys as HMAC only, except `paid_feature_person_day` (B734), a plain sha256 over a random user id,
  as the database makes it without the secret; same rules), and `platform.queue_kinds` (B224: global catalog of queue
  kinds and their action; same rules, only `platform.enqueue` reads it), and
  `audit.login_events` (B229: one row per minted session, a login has no business; same rules,
  `jovi_api` writes only through `audit.record_login`, append-only), and the email login tables
  `identity.email_codes`, `identity.email_verify_attempts`, `identity.user_logins` (B132: login
  email, password hash and codes before any business; same rules, definer functions only), and
  `messaging.push_tokens` (B73: a phone is the person's, for all their businesses; same rules), and
  `platform.acting_person` (B662: the person a core acts for, one row while a transaction writes, never
  committed; RLS on, no policy, no grant to any role, only functions granted to no one touch it), and
  `platform.admins` (B680: who may open the admin page, ids only; same rules, not even `jovi_api` reads it, rows only
  by hand), and `platform.admin_old_emails` (B853: the login email an admin had before, 30 days; the same, rows only by a trigger), and
  `jobs.copying` (B661: which copy a function has open; the same), and
  `platform.open_marks` (B843: which guard a function has open; the same), and
  `billing.features`, `billing.plans`, `billing.plan_features`, `billing.usage_days` (B677: the same for every
  business). No table of `billing` has a policy or a grant to any role
- Business tables no one reads, not even `service_role`: `platform.erased_customers` (B230, ids
  of erased customers), `identity.erased_members` (B232, techs an owner erased) and
  `identity.closed_businesses` (B386): RLS on, no policy, no table grant to any role; only the database owner
  (restore runbook) and definer functions granted to no one touch it
- `dispatch.passes` (B661, one job and its copy in another business): RLS on, no policy, no table grant to any role,
  `service_role` too. Read only in functions that check the caller in their own business and answer nothing of the other
  one that is not in the table of `agent-os/specs/2026-12-26-1000-pass-to-business/b661.md`
- `identity.outside_techs` (B652, people with no login), `dispatch.job_links` (B653),
  `dispatch.open_links` and `dispatch.link_asks` (B663) and `identity.invites`: RLS on,
  no policy, no grant to `authenticated`; `jovi_api` uses only definer functions
- `messaging.push_tickets` (B360, kept Expo tickets of a business): RLS on, no policy, no table
  grant to any role, `jovi_api` too; only the no-caller functions below and the cron planner
  touch it
- The `jobs` schema is not in the Data API (`db_schema` in
  `infra/terraform/modules/supabase-project/main.tf`), so its row policies are a second wall and the
  functions hide columns. `jobs_read` gives `job.view_all` the whole row, address and customer id too:
  change it before you put `jobs` in the Data API (B514)
- Hide soft-deleted rows in policies (`deleted_at is null`)
- Wrap `auth.uid()`, `auth.jwt()`, `platform.current_user_id()`, `my_business_ids()` and
  `my_business_ids_with()` in `(select ...)` so they run once per query, not per row. CI checks
  every policy (`supabase/tests/schema_rules.sql`, B176). It accepts `(select fn())` alone or in a
  cast, as in `business_id = any ((select platform.my_business_ids_with(key))::uuid[])` (Postgres
  shows it as `( SELECT fn() AS x)`); arguments with nested parentheses count as unwrapped
- Techs see only their own jobs and balances. Write the policy and a test that proves it
- A definer function that locks a job puts the own-job rule in the `where` of the `for update` read, not
  in a check after it, or a caller can hold or wait on a row that is not theirs. After a wait Postgres
  checks the `where` again on the new row (B553, `jobs.close_check_as`)
- The API uses a limited DB role, not the service role key. The Supabase secret key is used only
  in four adapters and, until `backup.read_only_storage` is on, the nightly file backup
  (`backup-files`, reads files), never for tables: Auth admin calls by the session minter; the Storage
  remover (`integrations/storage`, `remove` only) given only to the nightly
  `files.clean_storage` job; the Storage writer (`integrations/storage`, `StorageWriter.put`
  only) given only to the queue handlers `analytics.export_jobs` (B173, approved by Edan on #515,
  2026-12-20) and `documents.email_invoice` (B410, approved by Edan on 2026-12-22, #667); and the LogoReader (`integrations/storage`, read only, B318, approved by Edan on
  #574) given only to the files module, which uses it for the `/logo/{token}` route and, through
  `readInvoiceLogo`, for the queue handler `documents.email_invoice` (B454, approved by Edan on #714). No
  other route or queue handler uses it.
  The writer saves only to `exports` at `<business_id>/<export_id>.xlsx` and `invoices` at
  `<business_id>/<invoice_id>.pdf`; the
  LogoReader makes read links only in the `logos` bucket, at most 300 s long, and reads a logo's bytes
  (2 MB at most) through such a link, without the key. The link shows only the current logo; an invoice PDF
  also a replaced one. Each adapter
  refuses any other bucket (and the LogoReader a bad path or time) before calling Storage,
  tested ([ADR 0015](../../decisions/0015-session-after-api-check.md))
- `anon` gets one thing only: the Storage policy `backup_read` (B419, approved by Edan on 2026-12-23,
  #743; ADR 0015). It opens reads of `job-media`, `receipts`, `logos` and `invoices` to the file
  backup's own key, checked once per query by `(select files.backup_may_read())` for the one operation that reads a file. The key's
  hash is in `platform.backup_storage_key` (no `business_id`; RLS on, no policy, no grant). A new bucket: add it
  to the policy or to the ones not backed up, `backup_reads_files.sql` fails until then
- Service role only in named background jobs. Never in the app
- No-caller definer functions (no person, empty claims): `jovi_api` runs them from `db.asSystem`
  only, never `asCaller` (B22 `messaging.alert_unanswered_offers`; B201
  `messaging.alert_stuck_job`, from the stuck alert queue item; B73 `messaging.push_tokens_of`
  and `messaging.forget_push_tokens`, from the push sender; B360 `messaging.keep_push_tickets`,
  `messaging.due_push_tickets` and `messaging.settle_push_tickets`, from the push sender and the
  receipts queue item; B410 `documents.invoice_to_email`, from the invoice email queue item; B435
  `messaging.tell_job_added`, from the added job queue item; B451 `documents.settle_invoice_email`, from
  the two invoice email queue items; B532 `messaging.settle_estimate_email`, from the `EstimateSent`
  listener and its failed queue item; B333 `messaging.estimate_email`, from that listener, and
  `messaging.estimate_page`, from the estimate page after the link token checked out; B526
  `platform.email_cap_owner`, from the email cap; B722 `messaging.reply_address`, from the five customer
  emails right before each send; B454 `files.logo_for_invoice`, from the invoice email queue item; B681
  `billing.admin_change_email`, from the `AdminChangeSaved` listener; B848 `billing.admin_emails`, from the
  `PaidFeatureDayFull` listener; B294 `messaging.evening_summary` and B809
  `messaging.settle_up_reminder`, from their queue items). `billing.take` and `billing.give_back` (B677) work both ways:
  with a caller only for a live member's business, with none for any
- `jobs.tech_adds` (B435) has RLS on and no policy or grant: only definer functions read it. What it
  holds tells whether the business knew a customer, which the tech must never learn. The same for
  `jobs.imports` (B855), read with `import.run`
- A no-caller function that reads or deletes a person's data refuses (42501) when
  `auth.uid()` is not null, so a caller's claims can't reach it (B73), with a pgTAP case as
  `jovi_api` with claims. `platform.email_cap_owner` has no such refusal: it answers only an id, no
  name or contact, which the API hashes into a counter's key and never logs or answers
- Every RLS or permission change needs the `security-reviewer` agent and the owner's review
