# Shape: business picker on New job (B80)

Source: backlog row B80 (from B12), ADR 0010 (create calls name the business: "the only
business, or the one the person picks on the create screen when they have more than one"),
product-spec 8.4 (a tech can serve many businesses), V0 acceptance F1, approved design
`design/mobile/new-new-job-extras-sign-out-and-notices` N.1 (Business row on New job details)
and N.2 ("Create this job for" sheet).

Today `jobBusinessId` (`apps/mobile/src/features/new-job/business.ts`) takes the first business
by id that allows `job.create`. A person who creates jobs in two businesses cannot choose.

## Business names: a new route

No route gives a caller the names of all their businesses:

- `getBusinessDetails` needs `business.manage` (a tech can't), one business per call
- `getMySchedule` lists only businesses where the caller holds `job.update_status`, no owner flag
- The token holds ids and actions only; the web reads names per business as an owner

So: `GET /v1/me/businesses` (`listMyBusinesses`, identity), contract in
`packages/shared/src/contract/identity.ts`, exported from `@jovi/shared`. Not in
`identityRoutes` until the API serves it (`test-writer` adds it and runs `pnpm contract`).

| Field  | Value                                                                        |
| ------ | ---------------------------------------------------------------------------- |
| Method | GET `/v1/me/businesses`                                                      |
| Access | `signed_in`, `noBusinessCheck`: the caller's own memberships                 |
| Input  | none                                                                         |
| Answer | 200 `{ businesses: [{ id, name, owner }] }`, by name then id; `[]` when none |
| Errors | 401 (auth, as every `/v1` route), 503 `database_busy`                        |

Only live memberships: active, not deleted, live business, live role, live user (the
`platform.my_business_ids()` rule). `owner` is true when the membership's role key is `owner`.
Read as the caller (`db.asCaller`, `auth.uid()`) through `identity.my_businesses()`, a definer
function granted only to `jovi_api`: the API role has no table grants (ADR 0014), so the RLS
policies alone can't serve it. No new table; one migration for the function. No ETag: the answer
says who owns what.

## Phone

1. **Who sees the row**: the Business row (N.1) shows at the top of New job details only when the
   token gives `job.create` in 2 or more businesses. One business: no row, as today
2. **Row**: business initial in a circle, name, "Business for this job", chevron. Tap opens the
   sheet
3. **Sheet (N.2)**: title "Create this job for", text "The job, its money and its customer belong
   to this business.", one line per business with `job.create`: initial, name, subtitle "You own
   it" (owner) or "You take jobs here" (not owner), check on the chosen one. Order: as the route
   answers (name, then id). Tap picks it and closes the sheet
4. **Which business is chosen on open**: a calendar slot or customer card that names a business
   with `job.create` wins (as today). Else the last used business, if the token still gives it
   `job.create`. Else the first by id (`jobBusinessId`, needs no network)
5. **Switching**: the form is already keyed by person and business, so a switch shows that
   business's own draft (or a fresh form). The old business's draft stays saved for it. Job
   types, techs, customer lookup and time zone follow the new business
6. **Names**: `useMyBusinesses` reads the route (react-query). Businesses the route does not list
   (token older than a leave) are left out of the sheet. Until names come, the row shows
   "Business for this job" with no name; if the read fails, tapping the row reads again. The job
   still goes to the chosen business either way: the API checks `job.create` in the body's business

## Decisions (small, reversible, autopilot)

- **Last used** is saved on the phone in `deviceStorage`, key
  `jovi.newJob.lastBusiness.<userId>`, value the business id. Written when the person picks in the
  sheet and when a job is sent. Per person, so another login on the phone never gets it. Not
  cleared on sign out (an id is no secret, it is in the token)
- **Slot or customer card fixes the business**: the row shows its name with no chevron and does
  not open the sheet (the slot's tech and the customer belong to that business)
- **Subtitle rule**: owner gets "You own it", everyone else "You take jobs here" (V0 roles are
  owner and technician)
- **Sheet lists only `job.create` businesses** from the token, named by the route
- **Fallback is first by id**, not by name: it must work before names load and offline

## Out of scope

- The other N screens (job length, customer email, sign-out, businesses-left-out banner, saved sets)
- A business picker or filter anywhere else (ADR 0010)
- Showing business names on Today or Jobs
- Owner web (`apps/web`)
