# Shape: Phone to E.164 normalizer (B02)

## Scope

One pure helper in `@jovi/shared` that turns a phone typed by a person into E.164, so the same
customer is found whatever format was typed (F1, data model "keyed by E.164 phone"). The app uses
it to check input early; the API uses it before it stores or looks up a phone.

## Decisions

- Pilot is one US business, so a number without a `+` is read as a US/Canada (NANP) number:
  10 digits, or 11 digits starting with `1`. Spaces, dashes, dots and brackets are ignored
- A number that starts with `+` is already international: it is kept if it has 8 to 15 digits and
  does not start with `0` (E.164 limits). This keeps room for Israel later without a country table
- A US area code can't start with `0` or `1`, so those are rejected (catches a stray leading `1`)
- The exchange digit is not checked: the spec's own example `(555) 123-4567` must be valid
- Letters, extensions and empty input are rejected with `phone_invalid`. Expected bad input returns
  a `Result`, never throws (`standards/global/errors.md`)
- `E164Phone` is a branded string, like `Cents`, so code can't pass a raw phone where a clean one
  is needed. A zod schema (`e164PhoneSchema`) does the same check for API contracts
- No vendor library (libphonenumber): the pilot needs only NANP, and a big dependency in the app
  bundle is not worth it yet. Revisit when Israel numbers without `+` must be read

## Context

Source: `agent-os/product/reference/v0-acceptance.md` F1 ("Phones are always stored as E.164;
"(555) 123-4567" and "5551234567" are the same customer") and `product-spec.md` F1 / data model.
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-12.
