# Shape: fix(jobs): text rules, hidden address, safe undo [b524 b531 b514]

Three small security follow-ups from reviews. No new route, error code, table or permission.

## B524: job text refuses control characters (review of #799)

`createJob`, `addOwnJob` and `editJob` pass a NUL on to Postgres, which refuses it: a 500. Other
control characters are saved and can break or hide text. The contract refuses them, as `editCustomer`
does, with `packages/shared/src/control-characters.ts`: 400 `validation_failed`, path of the field,
message "No control characters".

| Field            | Routes                | Rule                                                                        |
| ---------------- | --------------------- | --------------------------------------------------------------------------- |
| `customerName`   | create, own add       | `anyControl`                                                                |
| `address`        | create, own add, edit | `anyControl`                                                                |
| `customFields.*` | create, own add, edit | text values: `anyControl`                                                   |
| `notes`          | create, own add, edit | `\r\n` and `\r` become `\n`, then `controlExceptLines`: lines and tabs stay |

- Trim comes first, so a tab or line break at the ends is still dropped, not refused
- Already safe, no change: `phone` (digits only), `customerEmail` (visible ASCII), `placeId` (regex),
  `leadSource`, ids and times. An unknown custom field key is a 400 before the database
- `addOwnJob` has its own `customerName`; the rest comes from `createJob.body`. One shared piece per
  field, so the three routes can't differ
- **Only inputs.** `customFieldsSchema` and `customFieldValueSchema` are also in answers (`jobSchema`,
  `customFieldListSchema`). They stay as they are: a job saved with a tab before this must still be read.
  The input gets its own schema

What the apps send today:

- Both new job forms send name, address with apt note, notes and custom text. A paste, or a name or
  address filled from an old customer, can hold a tab the person can't see. New `oneLine(text)` in
  `control-characters.ts` turns a run of control characters into one space and trims; both `toCreateBody`
  use it for name, address and custom text. Notes go through `cleanLines`: the same, but
  tabs and line breaks stay
- Edit in both apps sends type, time and length only: nothing to clean
- No screen calls `addOwnJob` yet
- Offline: only the close is queued on the phone, not these three. A failed new job stays a draft the
  person sends again, and goes through `oneLine` then. No queued write can get stuck
- An older app that sends a tab in a name or address gets a 400 on that field and keeps its draft

## B531: the calendar hides the address (spec of #793)

`getCalendar` needs only `job.view_all`, and sends every address. The Jobs table shows it by
`jobs.sees_customer`: with `customer.view`, or on the caller's own open job. The calendar takes the same rule.

- Hidden is `""`, not the table's `null`. Installed apps read the answer with `address: z.string()`, so a
  null would fail the whole calendar for them. `""` is what `jobs.job_answer` sends for the same rule.
  The contract keeps its type and gets a `describe`
- Name (`customer.view`) and phone (`team.manage`) rules do not change
- Both apps parse `""`, but draw " · $120", an empty "Where" row, and a label ending in ", ". Fixed:
  - Web `calendar.ts` `dayBlockLine`: only the part there is. `AssignDrawer`: no Where row
  - Phone `components/Block.tsx`: label and second line without the address
- Today, the money pages, new job and edit job read the calendar but not its address

## B514: tech added job follow-ups (reviews of #762, #776)

- **Undo.** `jobs.undo_own_job` locks the job before it checks that the caller added it, so a tech can hold
  any job of the business for a moment. New order: read `jobs.tech_adds` by `added_by = auth.uid()` with no
  lock, answer `not_found` if there is none; then lock the job; then read `jobs.tech_adds` **again**, since
  another undo may have finished while this one waited. Lock order (job, customer, `tech_adds`) stays
- **`rls.md`.** It gets a line: `jobs` is not in the Data API (`db_schema` in
  `infra/terraform/modules/supabase-project/main.tf` is `public,graphql_public`), so row policies are a
  second wall and functions hide columns. Putting it in needs `jobs_read` changed first
- **`job.view_all` without `customer.view`.** `jobs_read` gives this role the whole row, with the real
  `customer_id`, address and notes, in a direct read. No one can make one today: see above, and no API code
  reads `jobs.jobs` outside functions. The API answers do hide them; the calendar was the gap. Tests pin
  this role's calendar and its own added job

## Database

One migration, `20261223239000_calendar_address_and_undo_order.sql`, functions only. Rename it if a newer one
lands first.

| Function (security definer, granted to `jovi_api`) | Newest body                                   | Change                                                                               |
| -------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------ |
| `jobs.calendar(uuid, date, integer, boolean)`      | `20261223223000_calendar_customer_fields.sql` | `address` is `''` unless `jobs.sees_customer`, with the list of businesses read once |
| `jobs.undo_own_job(uuid, uuid)`                    | `20261223213300_tech_adds_job.sql`            | reads `tech_adds` before and after the lock                                          |

- `create or replace` with the same signatures: grants stay, so no revoke or grant line
- `supabase/tests/business_isolation.sql`: no line changes. Both are listed already
  (`jobs.calendar(uuid,date,integer,boolean)`, `jobs.undo_own_job(uuid,uuid)`)
- Not touched: `jobs.sees_customer`, `jobs.remove_added_job` (newest `20261223230000_edit_customer.sql`),
  any policy

## Decisions

- Tabs and line breaks in a name or address are refused too, not only NUL: same as `editCustomer`
- Cancel, close and the other text fields of jobs are not in this PR (see acceptance, out of scope)
- Half a surrogate pair is refused in the same fields ("No broken characters"): the same 500 in a custom
  field or an edit. `oneLine` drops it, so a cut emoji never blocks the form
- Text of control characters only counts as blank in both forms
- `jobs_read` is not changed: a policy is an access choice, and nothing can reach it. A question for Edan

## Other open PRs

- #813 rewrites calendar words in both apps and `packages/shared/src/calendar`. Here only `dayBlockLine`, the
  Where row and the phone block's label and second line change; no words, no `packages/shared/src/calendar`
- #816 changes estimates and `contract/estimates.ts`: not touched. `openapi.yaml` comes from `pnpm contract`
- #822 rewrites the phone's new job form: here only `toCreateBody` in `form.ts`
