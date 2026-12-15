# Shape: New job from a customer card (B84)

## Scope

Product-spec F1 names three ways into New job: "+" in the command bar, "New job" from a customer
card, and "Duplicate" on an old job. "+" shipped with B12. This spec adds the customer card one:
the button "New job for Tom" at the bottom of the card (B25) opens New job with the customer's
phone, name and last address already in the form. The phone then works as if typed: the lookup
chip ("3 past jobs, last $180", B83) and the open job warning (B12) show as usual.

"Duplicate" on a past job is not built here (see acceptance "Out of scope"): the phone has no
past job screen for the owner yet, the approved Past job design shows no Duplicate button, and no
route answers a past job's job type id, custom fields, price, source and notes. It needs Edan.

Design (approved 2026-12-13): `design/mobile/new-owner-phone-dashboard-and-customers/`
"Customer detail / Default" (the "New job for Tom" button), `design/mobile/owner-companion-new-job/`
"Phone first" (known customer: name, last address and the chip).

## Routes

None new or changed. Mobile only. Uses what B09, B12, B25 and B83 shipped:

- `GET /v1/customers/{customerId}` (`getCustomer`, already held by the card): phone (E.164),
  name, last address
- `POST /v1/customers/lookup` (`lookupCustomer`, already called by New job for a full phone)
- `POST /v1/jobs` (`createJob`): unchanged

## Phone (`apps/mobile`)

- `features/customers`: `CustomerScreen` shows a full-width accent `Button` pinned at the bottom
  when the card is ready and the person has `job.create` in the card's business. Label from a
  pure function in `customers.ts`: "New job for {first word of the name}", or "New job" when the
  customer has no name. Tap: `router.push` New job with the card's `businessId` and the
  customer's `phone`, `name` and `address` as route params (the router keeps them in memory on
  the device; nothing new is sent). The route object comes from the new-job door
  (`newJobRoute`), so customers does not know New job's path or params
- `features/new-job`: `app/new-job.tsx` reads the customer params next to the slot ones.
  `NewJobScreen` keeps them only when `businessId` is a business where the person has
  `job.create` (same check as the slot). A pure `draftFromCustomer(draft, customer)` (next to
  `draftFromSlot`) replaces phone, name and street with the customer's and clears the apt note;
  everything else already typed stays, like the slot rule (B137). `draftOnOpen` applies it once,
  when the form opens. The existing lookup then fills nothing (fields are not blank) and shows
  the chip
- i18n: `customers.newJobFor` ("New job for {name}"), `customers.newJob` ("New job")

## Decisions (autopilot, small and reversible)

- **Saved draft**: a saved draft is not thrown away (v0-acceptance F1 "an unsent draft is saved
  and comes back"); only the customer fields are replaced, as the slot replaces only time and tech
- **Apt note** is cleared: it belongs to the old address. The customer has no saved apt note
- **Params, not a reread**: the card already holds the customer, so New job needs no load or
  error state of its own
- **First name** = the first word of the trimmed name, as the design shows "Tom" for "Tom Becker"
