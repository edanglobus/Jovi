# Shape: Web Setup step 2, job types and typical price ranges (B285)

Source: backlog row B285 (B275 spec `2026-12-19-0905-web-create-account`, Out of scope),
product-spec F18 ("trade (Trade Pack) loads job types"), 6 Flows ("setup once (... job types)"),
8.5 (a pack is "loaded at signup, fully editable"; price ranges are data per business), V0
acceptance F18 ("sees ready job types from the trade pack"). Design: web Setup / Job types &
prices / Step 2 (`design/web/new-business-setup-team-and-roles/setup-job-types-and-prices-step-2.png`,
Figma `154:9180`: "Trade pack prefills job types; owner sets typical price ranges (hints, not
fixed prices)").

1. **Where**: a new owner page `/setup/job-types` on the shell layout (the design draws it inside
   the workspace sidebar, breadcrumb "Workspace / Job types & prices"). Step 1 (B275), once done,
   goes there instead of the web home
2. **Page** (thin, `apps/web/src/features/setup`): title "Job types & prices", subtitle "Step 2
   of 2 · Ready from your trade pack. Edit any line.", a table with columns "Job type" and
   "Typical price", one row per live job type from `listJobTypes` in pack order, "+ Add a job
   type" under the last row, "Continue" top right. Business: the first in the token with
   `business.manage` (`firstBusinessWith`), the one step 1 just made
3. **Edit any line**: each row has the name (1 to 60, trimmed) and a min and a max price typed as
   dollars (`centsOfText`; blank = no price; whole cents; 0 to `MAX_QUOTED_PRICE_CENTS`; min <=
   max when both). The pack ships no prices (locksmith pack: "prices are left to the owner"), so
   price boxes start blank
4. **Add**: "+ Add a job type" adds an empty row. On Continue a row with a name is sent with
   `addJobType` (icon `wrench`, 60 minutes, as the pack's "Other"; idempotency key made once per
   row); an empty row is skipped
5. **Continue**: checks every row first (all lines at once, no call on a problem). Then sends only
   changed rows, one at a time in table order: `editJobType` with only the changed fields, then
   new rows with `addJobType`. A row saved keeps its answer (`editJobType` may answer a new id when
   jobs use the type) so a retry sends only what is still unsaved. All saved: the web home (`/`).
   Nothing changed: straight to home, no call
6. **Errors**: 409 `job_type_name_taken` puts "Another job type has this name." on that row;
   400 path `priceMinCents` the min above max line; 409 `job_types_full` a page line; any other
   failure (403, 404, 503, network) the retry line. The page stays and keeps what was typed
7. **Steps and state**: plain `job-types-steps.ts` (rows from the answer, checks, the changed
   fields, the save order) and `hooks/use-setup-job-types.ts` (query, typed rows, `useOnce`);
   the page only lays out. Text through `t()`, styles from `tokens.css` and `features/ui`
   (`PageHeader`, `Table`, `TextField`, `Button`)
8. **Step 1 words**: the subtitle becomes "Step 1 of 2 · Used on emails and receipts your
   customers get." (B275 shape: "then Step 1 of 2 or of 3, by what is built")

## Decisions (small, reversible, autopilot)

- **No API, contract or DB change.** `listJobTypes`, `addJobType`, `editJobType` exist (B112).
  Job types are already loaded by `createBusiness` from the pack, so this page only edits
- **A route, not a held step**: the design puts step 2 in the shell, and a path survives a
  reload. Step 1 navigates to it once done. Anyone with `business.manage` may open it again
  later; it is a plain job type editor. No business with `business.manage` in the token: the
  page goes to the web home (display only; the API checks every call)
- **"Step 2 of 2"**, not "of 3": step 3 (invite) is not built (B275 Out of scope)
- **Generic words**: "Ready from your trade pack", never a trade name, so any pack reads right
- **Save on Continue**, not per cell: one button, one place for errors, matches the design
- **Added type**: icon `wrench` and 60 minutes are the pack's "Other" values; the owner can't pick
  an icon or length on this page (the design has neither)
- **No archive**: the design has no remove control; `archiveJobType` stays for a settings page

## Routes

None new. Uses `GET /v1/job-types` (signed in), `POST /v1/job-types` and
`PATCH /v1/job-types/{jobTypeId}` (`business.manage`).

## Out of scope

- **Tech share** column (35 %, 40 % per job type): no API or column holds a percent per job type;
  splits are per business, per tech and per job (B65). Product-spec 10 lists "Is the percent fixed
  per tech or per job type?" as open. Product question for Edan
- **Show to techs** toggle: no API, column or product-spec rule says what a hidden job type means
  for techs. Product question for Edan
- Step 3, invite first technician (B275 Out of scope; blocked on B38 and a web design)
- Archive, icon, length, custom fields of a job type on this page; a job types settings page
- The sidebar marking Settings for this path; the search box (shell rows of their own)
