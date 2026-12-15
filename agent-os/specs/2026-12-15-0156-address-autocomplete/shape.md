# Shape: New job address autocomplete (B82, F1, ADR 0019)

## Scope

The New job address field suggests addresses while the owner types (product-spec F1 "address
(required, autocomplete, past addresses ...)", "Google Places autocomplete"). Picking one fills
the street line with the full address. The customer's last address (already in customer lookup)
shows first as "Used on her last job". Design: `design/mobile/owner-companion-new-job`,
`new-job-new-job-phone-first.png` (address field, hint "Pick a suggestion or keep typing", list
with a clock row "Used on her last job" and pin rows "Suggestion").

The API calls Google Places API (New) behind a maps port with a fake (ADR 0019). The adapter
answers the address text and lat, lng from the Places result; no Geocoding call. The key stays in
the API (`GOOGLE_MAPS_API_KEY`, already in `platform/config.ts` and `.env.example`). Key not set:
the fake adapter. No table changes.

## Routes (contract in `packages/shared/src/contract/jobs.ts`, tag jobs)

| Route                                           | Access       | Body                                                             | Answer 200                                                                   |
| ----------------------------------------------- | ------------ | ---------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `suggestAddresses` POST `/v1/addresses/suggest` | `job.create` | `businessId`, `text` (3-200, trimmed), `sessionToken` (uuid)     | `{ suggestions: [{ placeId, mainText, secondaryText \| null }] }`, at most 5 |
| `resolveAddress` POST `/v1/addresses/resolve`   | `job.create` | `businessId`, `placeId` (`[A-Za-z0-9_-]{1,300}`), `sessionToken` | `{ address: { text, lat, lng } }`                                            |

Errors on both: 404 `not_found` (caller not in the business; resolve also: unknown place),
429 `rate_limited`, 503 `maps_unavailable`. Common 400, 401, 403 from `errorsOf`.
POST, not GET: the typed address is personal data and stays out of URLs and logs.

## Maps port (`apps/api/src/integrations/maps/`)

```ts
interface AddressSuggestionResult {
  placeId: string;
  mainText: string;
  secondaryText: string | null;
}
interface PlaceAddress {
  text: string;
  lat: number;
  lng: number;
}
interface MapsProvider {
  suggest(input: { text: string; sessionToken: string }): Promise<AddressSuggestionResult[]>;
  resolve(input: { placeId: string; sessionToken: string }): Promise<PlaceAddress | null>; // null: unknown place
}
```

Failures throw `MapsUnavailable` (reason `not_allowed` for 401/403, `unavailable` for 429, 5xx,
other 4xx, network error, 10 s timeout, a bad answer). Its message never holds the key, the
typed text or the answer body.

- `fake.ts`: `createFakeMapsProvider()`; a few fixed US addresses, suggests those whose text
  contains the typed words (case ignored), resolves their ids, `null` for others; records calls
- `google.ts`: `createGoogleMapsProvider({ apiKey, fetch })`
  - suggest: `POST https://places.googleapis.com/v1/places:autocomplete`, header
    `X-Goog-Api-Key`, body `{ input, sessionToken, includedRegionCodes: ["us"] }`; maps
    `suggestions[].placePrediction` to `placeId`, `structuredFormat.mainText.text`,
    `structuredFormat.secondaryText.text`; drops query predictions; first 5
  - resolve: `GET https://places.googleapis.com/v1/places/<placeId>?sessionToken=<token>`,
    headers `X-Goog-Api-Key`, `X-Goog-FieldMask: formattedAddress,location`; answers
    `formattedAddress`, `location.latitude`, `location.longitude`. 404 or 400 `INVALID_ARGUMENT`
    on the id: `null`
- `index.ts`: `createMapsProvider(config, deps?: { fetch })`: `GOOGLE_MAPS_API_KEY` set ->
  google, else fake (ADR 0019: no key, fake). Only `google.ts` and `index.ts` say Google
- `configSummary.maps` already shows whether the key is set

## API module

`modules/jobs`: application `suggest-addresses.ts` and `resolve-address.ts` (check the caller may
create jobs in the business, count a hit on a per-caller limiter, call the port, map
`MapsUnavailable` to 503 `maps_unavailable`). Route file `adapters/http/addresses.routes.ts`.
`createApp` gets `maps?: MapsProvider` (default fake); `server.ts` passes
`createMapsProvider(config)`.

## App (`apps/mobile/src/features/new-job/`)

- `address-suggest.ts` (pure): the rows to show: the customer's last address first (kind
  `past`), then the suggestions (kind `suggestion`) without one equal to the last address, at
  most 5 suggestion rows; nothing under 3 typed characters
- `hooks/use-address-suggestions.ts`: waits 300 ms after the last key, one session token per
  search (new one after a pick), asks `suggestAddresses`, drops a late answer for older text;
  `pick(row)`: past row fills the street as is; a suggestion calls `resolveAddress` and fills the
  street with `text`. A 503, 429 or network error shows no list and keeps what was typed
- `components/AddressSuggestions.tsx`: the list from the design, `@jovi/ui` rows, text via `t()`
  (`newJob.address.hint`, `.usedLastJob`, `.suggestion`)
- `NewJobScreen.tsx`: the hint and the list under the street field; draft and send unchanged

## Decisions (autopilot, small and reversible)

- Routes live in the jobs module (address of a new job) and its contract file; no new module
- Access `job.create`: only people who make jobs spend the Places budget
- Limit 60 address calls per caller per minute (in-memory `createRateLimiter`, as join). The key
  has a $20 budget alert (ADR 0019); 300 ms wait and 3 characters keep normal typing far below
- `includedRegionCodes: ["us"]`: the pilot business is in the US (mission)
- Session token from the device so Google bills one session per address pick
- lat, lng are answered but not saved: `createJob` has one address string and no V0 screen uses
  coordinates (directions open by deep link). Saving them is follow-up work

## Out of scope

- Saving lat, lng on the job (needs a `jobs` migration and a `createJob` field)
- More than the last address under "past addresses" (needs a customer addresses query)
- Location bias by the business address, other countries
- Map view, Geocoding API, Maps JavaScript API (off by ADR 0019)
- Terraform secret value and deployed key (Edan; `prod.tfvars` comment already there)
- Web new job form
