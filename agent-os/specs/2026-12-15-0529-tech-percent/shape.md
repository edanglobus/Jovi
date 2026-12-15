# Shape: Change a tech's percent and the business default (B110)

## Scope

The owner changes one tech's split percent (`team.manage`) and the business default percent
(`business.manage`). A change counts for jobs closed after it only: closed jobs and their ledger
lines keep the percent they were closed with. Every change is in the audit log. Traces to
product-spec F4 ("default 35%, overridable per tech or per job"), 8.6 ("Manage techs and split
percents": owner only; "Business settings": owner only), the data model (`businesses` default
split, `memberships` split percent) and V0 acceptance F4 ("Job percent beats tech percent, which
beats the business default", "Percents are whole numbers 0-100; 37.5% is rejected") and 8.6
audit ("permission change ... before and after"). B113 (business details) left the default split
to this item. API and database only: the web form is B103 (W7), the team list with percents is
B114.

## Routes

| Method | Path                                | Access            | Errors                                                                                 |
| ------ | ----------------------------------- | ----------------- | -------------------------------------------------------------------------------------- |
| POST   | `/v1/members/percent`               | `team.manage`     | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 503 `database_busy` |
| PUT    | `/v1/businesses/{businessId}/split` | `business.manage` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 503 `database_busy` |

- `setMemberPercent` body: `businessId`, `userId`, `techPercent` (whole number 0-100, or `null`
  to follow the business default). Ids in the body, as `disableMember` (same `/v1/members`
  family). Answers 200 `{ member: memberPercentSchema }`
- `memberPercentSchema` = `businessId`, `userId`, `techPercent` (0-100 or null),
  `percentInUse` (the percent the next close of this tech's job uses when the job has no own
  percent: `techPercent`, else the business default)
- `setBusinessSplit` body: `defaultTechPercent` (whole number 0-100, no null: a business always
  has a default). PUT: the split settings are one small doc, replaced whole. Answers 200
  `{ split: businessSplitSchema }` = `businessId`, `defaultTechPercent`
- Both contracts are written in `packages/shared/src/contract/identity.ts` and exported, but not
  in `identityRoutes` until the handlers exist (drift test)

## Why "jobs closed after the change only" already holds (existing code)

- `jobs.close_view` (migration `20261214040000_close_job.sql`) reads the percents through
  `identity.split_percents(business, tech)` at close time, with the job locked;
  `close-job.ts` picks the percent (`pickSplitPercent`) and `jobs.close_job` saves it on the job
  (`jobs.jobs.tech_percent`) with the shares. So a close reads whatever percent is saved when it
  runs: a close that starts after the change commits uses the new one
- `correct-amount.ts` (B17) splits again with the job's saved `jobs.jobs.tech_percent`, never the
  membership's, so an owner correction of an old job keeps the old percent
- `ledger.entries` is append-only (refuse trigger, B17); this item writes no ledger line and no
  `jobs.jobs` row. The balance and settlements read ledger lines only
- The close preview (B90, `close_preview.sql`) reads the live percents: it shows the new percent
  from the change on, which is right for a job not closed yet

So this item only updates `identity.memberships.tech_percent` and
`identity.businesses.default_tech_percent`. Tests prove it end to end: close a job, change the
percent, read the job, its ledger line and the balance: unchanged; close a second job: new percent.

## Decisions (autopilot, small and reversible)

- **Audit**: `identity.memberships` and `identity.businesses` already have the
  `audit.capture_change` trigger (migration `20261212231500_audit_log.sql`), and `tech_percent`
  and `default_tech_percent` are listed in `audit.columns` as not personal, so the audit row keeps
  the old and new percent unmasked, with the owner as actor. No new audit code
- **Same percent again**: 200 with the same answer, no update, so no audit row (the function
  skips the update when nothing changes). No `Idempotency-Key`: no money moves now
- **`null` tech percent** means "follow the business default" (the order in the glossary
  "Split"). Today every joined tech has an own percent (join copies the invite's percent), so
  `null` is how the owner puts a tech back on the default
- **The default changes**: new invites without a percent (`create_invite` already falls back to
  `default_tech_percent`) and closes of techs whose percent is null. Techs with an own percent
  and open invites keep theirs (see Out of scope, needs-edan)
- **Who**: any live membership of the business, owner included (an owner-operator may close own
  jobs; `split_percents` reads any member's percent). A disabled member, a removed membership, a
  removed person, or a business the caller is not in: 404 `not_found` (disabled = the business
  is closed to them; join sets the percent from the new invite anyway)
- **Removed business** (derived): a new token no longer lists it, so 404 at the door. A token
  issued before the removal (up to one hour old) meets `can()` in the function: 403
  `permission_denied`, same as other routes
- **Checks twice**: the contract (`z.int().min(0).max(100)`, so 37.5 and 101 are 400) and the
  database function (`invalid_percent` outcome, mapped to 400), so a direct caller gets an
  outcome, not a raw check error. `can()` is checked again in the function (404 when not allowed)
- **Functions** `identity.set_member_percent(business uuid, member uuid, percent smallint,
  follow_default boolean)` and `identity.set_business_split(business uuid, percent smallint)`,
  security definer, granted only to `jovi_api` (ADR 0014), listed in `business_isolation.sql`.
  Answer `{outcome}`: `changed {member | split}` | `not_found` | `invalid_percent`
- **Module**: all code in `apps/api/src/modules/identity` (application `split-percents.ts`,
  repo `split-percents.repo.ts`, routes `split-percents.routes.ts`, wired in `identity/index.ts`
  and `identity.routes.ts`). The identity module's own `MemberRouteDeps`-style deps keep
  `app.ts` and `server.ts` unchanged

## Touches

`apps/api/src/modules/identity`, `packages/shared/src/contract/identity.ts`,
`packages/shared/src/index.ts`, `apps/api/openapi.yaml`, `supabase/migrations` (new),
`supabase/tests` (`split_percents.sql` new, `business_isolation.sql`),
`agent-os/standards/testing/permission-matrix.md`; tables: `identity.memberships`,
`identity.businesses` (update only, no schema change); functions `identity.set_member_percent`,
`identity.set_business_split` (new)

## Out of scope

- See `acceptance.md`
