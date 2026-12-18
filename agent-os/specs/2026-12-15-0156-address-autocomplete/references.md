# References for B82

- `agent-os/decisions/0019-maps-google-places-only.md`
- `agent-os/product/reference/product-spec.md` F1 (fields, "Google Places autocomplete"), 8.6
- `agent-os/product/reference/v0-acceptance.md` F1
- Design: `design/mobile/owner-companion-new-job/new-job-new-job-phone-first.png`, `-full-form.png`
- Pattern: `apps/api/src/integrations/email` (fetch injected, errors without bodies), join rate
  limit (`platform/rate-limit.ts`)
- Places API (New): `places:autocomplete` (POST, `X-Goog-Api-Key`, `sessionToken`,
  `includedRegionCodes`), Place Details `GET /v1/places/{id}` with `X-Goog-FieldMask`
