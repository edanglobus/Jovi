# Acceptance: Phone to E.164 normalizer (B02)

Each line becomes one test with the same words. Tests are written before code.
Source: `reference/v0-acceptance.md` F1 and `reference/product-spec.md` F1.

## Normalize

- [ ] Given "(555) 123-4567" and "5551234567", when they are normalized, then both become "+15551234567"
- [ ] Given a US number with a leading 1, like "1-555-123-4567", when it is normalized, then it becomes "+15551234567"
- [ ] Given a US number written with + and the country code, like "+1 555 123 4567", when it is normalized, then it becomes "+15551234567"
- [ ] Given a number with spaces, dots or dashes, like " 555.123.4567 ", when it is normalized, then the separators are dropped
- [ ] Given an international number with +, like "+972 52-123-4567", when it is normalized, then it becomes "+972521234567"
- [ ] Given a number that is already E.164, when it is normalized again, then it does not change

## Reject

- [ ] Given an empty or blank phone, when it is normalized, then it fails with `phone_invalid`
- [ ] Given a US number with too few or too many digits, when it is normalized, then it fails with `phone_invalid`
- [ ] Given a US area code that starts with 0 or 1, when it is normalized, then it fails with `phone_invalid`
- [ ] Given letters or an extension, like "555-CALL-NOW" or "5551234567 ext 2", when it is normalized, then it fails with `phone_invalid`
- [ ] Given a + number with fewer than 8 or more than 15 digits, or a country code starting with 0, when it is normalized, then it fails with `phone_invalid`

## Schema

- [ ] Given a phone in any accepted format, when the zod schema parses it, then the value is the E.164 phone
- [ ] Given an invalid phone, when the zod schema parses it, then parsing fails with the message `phone_invalid`

## Permissions

- None here: a pure helper with no access path. Who may see a phone is checked in B09, B13 and B25

## Out of scope

- Reading national numbers of other countries without `+` (Israel "052-..."): needs a business
  country, comes with the Israel market
- Checking that a number really exists or can get SMS (B30, B31)
- Finding customers by part of a phone (B24 search)
