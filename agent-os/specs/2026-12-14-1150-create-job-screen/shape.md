# Shape: Create job screen with draft saved on device (B12)

> 2026-12-14: the owner web is now its own app, `apps/web` (ADR 0016). Notes here about an
> "owner web build" of this Expo app no longer apply.

## Scope

F1 on the phone: the owner opens **New job** from Today, types phone, name, address, picks a job
type (its custom fields show), urgent, price quoted, source and notes, and taps **Create job**.
The API (B10, `POST /v1/jobs`) decides; the app shows. The form is saved on the device as it is
typed and comes back after the app is closed. Design: `design/mobile/owner-companion-new-job/`
(Phone first, Full form, Duplicate warning) and `design/mobile/states-new-job/`.

## Routes

| Method | Path            | Access                 | Errors                                   |
| ------ | --------------- | ---------------------- | ---------------------------------------- |
| GET    | `/v1/job-types` | member of the business | 400 `validation_failed`, 404 `not_found` |

- Query: `businessId`. Answer 200: `{ jobTypes: JobType[] }` (B07 `jobTypeSchema`), live types in
  pack order. Read through `jobs.list_job_types(business)`, a definer function granted to
  `jovi_api`, that refuses (42501) anyone not in the business. The route answers 404 from the token before the
  database is asked; a stale token (removed since) gets the database's 42501 as 403
  `permission_denied`, like every route (B58)
- Any member may read them: techs see job types on offers and jobs (RLS `job_types_read`, B07)

## Decisions (autopilot, small and reversible)

- **Which business**: the app reads the `businesses` claim from the access token (ids and actions,
  display only; the API still checks). New job uses the first business where the person has
  `job.create`, and shows New job only to such people. A picker for someone who creates jobs in
  two businesses needs business names: new row B80
- **Claim reader moves to `@jovi/shared`** (`readBusinessesClaim`), so the API token check and
  the app read the claim the same way (reuse rule)
- **Draft** is one JSON value per signed-in person and business (`jovi.newJob.draft.<userId>.<businessId>`) in
  `expo-secure-store`, split by the auth feature's chunked storage: it holds phone and address
  (personal data), so never AsyncStorage. Saved 500 ms after the last change; cleared when the job
  is created, and dropped when older than 24 hours (customer details don't stay on a phone for
  good; security review). The limit is checked when New job opens; a draft never opened again
  stays in the keychain until then (known limit; a sweep at sign-out can come with B44). Saves run
  one at a time and stop once the job is created (`draft-saver.ts`). The job id is made once per draft, so a retry or "Create anyway" never makes two jobs
- **Required fields are marked in the app** before sending (phone, address, job type, required
  custom fields) so nothing is sent half-filled; the API checks again and its 400 paths are shown
  under the same fields
- **Phone lookup** runs when the phone is a full US number (`toE164`), through `lookupCustomer`
  (B09). It fills name and address only when they are empty, and shows the past job count. A
  person without `customer.view` gets no lookup
- **Apt, gate, parking** is a second field joined to the street as `street · apt` in `address`
  (the API has one address field)
- **Open job warning**: 409 `open_job_exists` shows the warning card; "Create anyway" sends again
  with `allowOpenJob: true`. "Open #1042" needs a job screen (B20): not shown yet
- **Button reads "Create job"**, not "Send job": who gets the job comes with B79, so B12 only
  creates it (status `new`). The design's "Send job" returns with B79
- **Price** is typed in dollars and sent as cents (`toCents`); empty = not sent
- **TanStack Query** is set up here (first server data on screen): job types (`useJobTypes`) and
  the customer lookup are queries, Create job is a mutation
- **Offline**: a failed request (`service_unavailable`) keeps the draft and shows "No connection.
  Your draft is saved." Real offline queueing is B28

- **Job types are not paged**: a business's job types are a short catalogue (a pack has about
  10), so `listJobTypes` answers them all, capped at `MAX_JOB_TYPES` (200), like `listBalances`
- **Close** is a small tinted "Close" button, and job type tiles show names only: the app has no
  icon set yet (`IconButton` draws only chevron-back). Icons come with the icon set
- **Chips, tiles and cards stay in `features/new-job/components`**: only this screen uses them.
  They move to `@jovi/ui` (with stories and baselines) when a second screen needs them (reuse rule)
- **Device storage** for other features is `deviceStorage` from the auth door (chunked
  secure-store on phones, the tab's `sessionStorage` on the owner web build)
- **Cached answers are dropped when the signed-in person changes** (`QueryProvider`), so a
  customer lookup never reaches the next person on a shared phone (security review)
- **Number custom fields and a job type missing from the list** are marked in place too, so the
  banner never asks to fix a field that shows no mark. Create job waits until job types loaded

## Out of scope

- Who gets it (Send to all, Pick techs, Assign directly, I'll take it): B79
- Business picker for more than one business: B80
- When: "Pick date & time" (scheduled jobs; needs a date picker): B81. Only "Now" is sent
- Today job card and "Job sent" toast: B20 (Owner board)
- Open the existing job from the warning: B20
- Address autocomplete and past addresses (needs a maps provider): B82
- Last job amount on the customer chip: B83
- New job from a customer card, Duplicate on a past job: B84
- Edit a job before or after accept: B85
