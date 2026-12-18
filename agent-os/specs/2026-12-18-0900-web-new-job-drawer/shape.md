# Shape: New job drawer on web (B156, W3b)

Owner web (ADR 0016). Edan, issue #183 (2026-12-18): New job is a **drawer**, not a page. The
approved drawer design is `design/web/new-job/new-job-new-job-drawer.png` (Figma `71:2851`,
approved 2026-12-13): "Same fields and order as the phone sheet, in two columns where it fits".
The address suggestion list follows `design/web/04-new-job-owner-and-dispatcher` (approved
2026-12-13), the only web picture of it.

## What it is

- A **New job** button at the top of the sidebar (drawer design) opens the drawer over any
  owner page. It shows when some business gives `job.create` (display only; the API checks)
- The drawer works in the first business (by id) with `job.create` (`firstBusinessWith`)
- Fields in the design's order: Phone + Name (two columns), Address, Job type chips (+ the type's
  custom fields, built from `fields`, never per trade), Price quoted (+ "Usual $95–$185" from the
  type's range), When (Now / Pick date & time), Where did they find you (lead source chips), Who
  gets it. Footer: Save draft, Send job
- Known phone (`customer.view`): `POST /v1/customers/lookup` once the phone is a full US number;
  "Found: Maria Lopez · 3 jobs" under the phone, name and address fill only where empty, "Last
  used address" under the address while it is the customer's last one
- Address (B82, B207): from 3 typed characters, up to 5 suggestions (`suggestAddresses`, 250 ms
  debounce, one session token per drawer draft); a pick fills the address and sends its
  `placeId`; typing over it drops the `placeId`. `maps_unavailable` or `rate_limited`: no list,
  the typed address is sent as typed
- When (B81): Now sends no `scheduledAt`. Pick date & time shows a `datetime-local` input read
  as the **business** wall time (time zone from `useBusinessDay`), sent as UTC. A past time is
  refused in place; without the zone the input is off with a note
- Who gets it (B79, needs `job.assign`): Send to all (default) and I'll take it (also needs
  `job.accept`). Send job = `createJob`, then `sendOffers` (no `techIds`) or `assignJob` to the
  signed-in person. Without `job.assign` the rows are hidden and the button reads Create job
- After create: dispatch failures keep the created job (Try again sends only the offer or
  assign; never a second job). `tech_busy` on I'll take it: "Assign anyway" sends `allowOverlap`
- Draft autosaves to the tab's `sessionStorage` (same lifetime as the tab's session, never
  `localStorage`), one per business. Save draft closes the drawer; the X too (the draft stays).
  Created: the draft is cleared, the drawer closes, and the board, calendar and jobs queries are
  asked again

## API

No route, contract or database change. Routes used as they are: `listJobTypes`,
`lookupCustomer`, `suggestAddresses`, `createJob`, `sendOffers`, `assignJob` (and `getCalendar`
through `useBusinessDay` for the time zone).

## Code

`apps/web/src/features/new-job/`: `form.ts` (draft, problems, create body, fills), `when.ts`
(business wall time), `dispatch.ts` (create then offer or assign, outcomes), `draft-store.ts`
(tab storage), `api.ts`, `hooks/use-new-job.ts`, `components/NewJobDrawer.tsx` and small parts,
`index.ts`. Shell: a New job button in `WebSidebar`, the drawer mounted in `AppShell`. Auth: a
`useUserId` hook (I'll take it needs the signed-in person's id).

The phone's `apps/mobile/src/features/new-job` has the same rules; it is not moved down to
`@jovi/shared` here (B233 changes it in parallel). Web keeps a smaller draft (one address
field, no Urgent, notes or kept tech). Follow-up: move the shared form rules down after B233.
