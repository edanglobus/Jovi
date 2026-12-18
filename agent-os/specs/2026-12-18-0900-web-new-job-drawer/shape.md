# Shape: New job drawer on web (B156, W3b)

Owner web (ADR 0016). Edan, issue #183 (2026-12-18): New job is a **drawer**, not a page. The
approved drawer is `design/web/new-team-actions-job-money-insights-and-log-in-web/jobs-new-job-drawer.png`
(Figma `212:10536`, approved 2026-12-18): "Same fields as the phone, with email, length and who
gets it". It replaces the 2026-12-13 drawer this item was first built from. The address
suggestion list follows `design/web/04-new-job-owner-and-dispatcher`, the only web picture of it.

## What it is

- A **New job** button at the top of the sidebar opens the drawer over any owner page. It shows
  when some business gives `job.create` (display only; the API checks)
- The drawer works in the first business (by id) with `job.create` (`firstBusinessWith`)
- Three cards, as designed. **Customer**: Name + Phone (two columns), Email (optional, "For the
  receipt and the review request."), Address. **Job**: Job type (a list) + Price (two columns),
  the type's custom fields (built from `fields`, never per trade), then When. **Who gets it**:
  Send to free techs (default) or Leave unassigned. Footer: Cancel, Create job
- Known phone (`customer.view`): `POST /v1/customers/lookup` once the phone is a full US number;
  "Found: Maria Lopez · 3 jobs" under the phone, name and address fill only where empty, "Last
  used address" under the address while it is the customer's last one
- Address (B82, B207): from 3 typed characters, up to 5 suggestions (`suggestAddresses`, 250 ms
  debounce, one session token per drawer); a pick sends its `placeId`; typing over it drops it.
  `maps_unavailable` or `rate_limited`: no list, the typed address is sent as typed
- Price: the type's usual range is the empty box's placeholder ("$180 to $420"); one typed price
  is sent as `quotedPriceCents`
- When (B81, named by the backlog row though not in the picture): Now sends no `scheduledAt`.
  Pick date & time shows a `datetime-local` input read as the **business** wall time (time zone
  from `useBusinessDay`), sent as UTC. A past time is refused in place
- Who gets it (B79, needs `job.assign`): Create job = `createJob`, then `sendOffers` with no
  `techIds` for Send to free techs (the API offers to everyone free who can accept); Leave
  unassigned sends only `createJob`. Without `job.assign` the card is hidden
- After create: an offer failure keeps the created job (Try again sends only the offer; never a
  second job)
- Draft autosaves to the tab's `sessionStorage` (never `localStorage`), one per business. Cancel
  and X close the drawer and keep the draft. Created: the draft is cleared, the drawer closes and
  the board, calendar and jobs queries are asked again

## API

No route, contract or database change. Routes used as they are: `listJobTypes`,
`lookupCustomer`, `suggestAddresses`, `createJob` (with `customerEmail`), `sendOffers` (and
`getCalendar` through `useBusinessDay` for the time zone).

## Code

`apps/web/src/features/new-job/`: `form.ts` (draft, problems, create body, fills), `when.ts`
(business wall time), `dispatch.ts` (create then offer, outcomes), `draft-store.ts` (tab
storage), `api.ts`, `hooks/use-new-job.ts`, `components/NewJobDrawer.tsx` and small parts,
`index.ts`. Shell: a New job button in `WebSidebar`, the drawer mounted in `AppShell`.

The phone's `apps/mobile/src/features/new-job` has the same rules; it is not moved down to
`@jovi/shared` here (B233 changes it in parallel). Follow-up: move the shared form rules down
after B233.
