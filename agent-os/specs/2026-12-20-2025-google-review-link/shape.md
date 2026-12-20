# Shape: Google review link (B295)

## Scope

The owner sets the business's Google review link in Business details: they search the business
with Places, pick it, and save its Place ID. The review request email (B127, already built) then
links straight to Google; with no Place ID it sends nothing, as today. Traces to product-spec F6
("review request with a direct Google link 2-24 h later ... built from the business's Google
Place ID") and Flows ("Owner: setup once (business details, Google review link, ...)"), and to
Edan's answer on issue #428: the owner picks the business with Places in Business details, the
email links straight to Google, no star page; Yelp in a later version.

Already there (B127, migration `20261219101000`): `identity.businesses.google_place_id` (check
`^[A-Za-z0-9_-]{1,255}$`), the door `identity.business_place_id`, and the email's link
`https://search.google.com/local/writereview?placeid=<id>`. Missing: a way to set it, a business
search, and a screen. This slice adds them: API, database and the web Business details drawer
(design `web/new-job-edit-money-fixes-erase-and-setup-web`, row "Settings / Business details /
Google review link", approved 2026-12-20). No phone screen (no design).

## Routes

| Method | Path                                                | Access            | Errors                                                                                                                                    |
| ------ | --------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/v1/businesses/{businessId}/google-places/suggest` | `business.manage` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` (other or removed business), 429 `rate_limited`, 503 `maps_unavailable` |
| GET    | `/v1/businesses/{businessId}` (changed)             | `business.manage` | as today                                                                                                                                  |
| PATCH  | `/v1/businesses/{businessId}` (changed)             | `business.manage` | as today                                                                                                                                  |

- **New `suggestBusinessPlaces`** (contract written in `packages/shared/src/contract/identity.ts`,
  not in `routes.ts` yet): body `{ text (trim, 3-200), sessionToken (uuid) }`. POST so the typed
  text stays out of URLs and logs. Answers 200 `{ suggestions: googlePlace[] }`, at most 5.
  Places Autocomplete (New) with `includedPrimaryTypes: ["establishment"]` and region US, so
  businesses come back, not street addresses
- **`googlePlace`** = `placeId` (`^[A-Za-z0-9_-]{1,255}$`, the B127 check), `name` (1-200, the
  suggestion's main text), `address` (1-300 or null, its secondary text)
- **`businessDetails`** gains `googlePlace: googlePlace | null` (null: not set, no review email)
- **`updateBusinessDetails`** body gains `googlePlace: googlePlaceInput | null` (optional). Sent:
  saved whole (id, name, address together); `null`: cleared; left out: kept. It counts as a
  field for "send at least one field". Answers the whole business as today

## Decisions (autopilot, small and reversible)

- **The name and address are saved with the Place ID** (two new nullable columns
  `google_place_name`, `google_place_address` on `identity.businesses`). The drawer shows the
  saved pick on reopen without a paid Place Details call. They are display text only, sent by
  the owner from the suggestion; the email uses only the Place ID. Check: name and Place ID are
  both set or both null; the address may be null only when the name is set or not
- **No Place Details call on save**: the Place ID is saved as picked (format checked by the
  contract and the B127 column check). A wrong pick is the owner's to fix; a Place ID Google no
  longer knows makes a link that opens Google's own error page, no send fails
- **Places budget**: the search shares the per-caller Places limit with address search
  (`address_per_user`, 60 a minute, one `Limiter` passed in from `app.ts`; identity does not
  import jobs). With no Details call, each autocomplete call is one billed "Autocomplete
  Request" (Essentials, inside the monthly free calls for a 2-3 tech pilot). The app waits
  300 ms after typing, as address search does. Same session token for one search
- **Maps port**: `suggest` gains an optional `kind: "address" | "business"` (default address,
  so B82 and the job drawer are unchanged). `business` adds `includedPrimaryTypes:
  ["establishment"]`. The fake answers a few fixed businesses for `business`
- **Identity gets its own port** `BusinessPlaceSearch` (application/ports.ts); `app.ts` adapts
  the maps provider. Failures map like address search: `not_allowed` logs an error, the rest a
  warning; the route answers 503 `maps_unavailable`
- **Database**: migration (name sorts after `20261220191200`) adds the two columns with checks,
  `audit.columns` rows (not personal: a public business listing, like `google_place_id`), drops
  and recreates `identity.update_business` with `new_google_place jsonb, clear_google_place
  boolean`, and recreates `identity.business_details_json` with `google_place`. Same values again
  change nothing (no empty audit row). Grants as today (`jovi_api` via the definer functions)
- **Web**: `/settings` stops being "coming soon": header "Settings" / "Your business, team
  access and log in" (design) and one "Business details" button that opens the drawer (the
  opener is not in the design: smallest possible, a later Settings design replaces it). Drawer
  per the design: Business card (name and main phone editable, address shown read-only as one
  line, since the six-part address form has no web design), Google review link card (search
  field, up to 5 radio cards, the info line "No star page first. A Yelp link comes later."),
  Cancel and Save. Save sends one PATCH with only the changed fields. A "Remove" link under the
  saved pick clears it (`googlePlace: null`): smallest way to honour "Empty = no review email"
- New feature folder `apps/web/src/features/settings` (pages, components, hooks), text through
  `t()` in `apps/web/src/i18n/en.ts` (new `settings.*` keys only; #516 and #522 also add keys
  there: additive). No change to `apps/web/src/features/ui` (open PR #522 changes it)

## Touches

`packages/shared/src/contract/identity.ts`, `apps/api/src/modules/identity`,
`apps/api/src/integrations/maps`, `apps/api/src/app.ts` (wiring), `apps/web/src/features/settings`
(new), `apps/web/src/routes/settings.tsx`, `apps/web/src/i18n`, `supabase/migrations`,
`supabase/tests`; table `identity.businesses` (columns `google_place_name`,
`google_place_address`), functions `identity.update_business`, `identity.business_details_json`,
`identity.check_business_manage` (live check before a Places search).
No change to `apps/api/src/modules/messaging` (B127 already reads the Place ID).

## Out of scope

- Phone screen (no design), the star page (Edan #428: no), a Yelp link (Edan: later version)
- Editing the six-part business address and time zone on web (no web design for the parts)
- Checking the Place ID with a Place Details call, showing Google's rating or review count
- The rest of the Settings page (job types, team access, log in)
