# Acceptance: Phone to E.164 normalizer (B02)

Each line becomes one test with the same words. Tests are written before code.
Source: `reference/v0-acceptance.md` F1 and `reference/product-spec.md` F1.

## Normalize

- [x] Given "(555) 123-4567", when it is normalized, then it is "+15551234567"
- [x] Given "5551234567", when it is normalized, then it is the same as "(555) 123-4567"
- [x] Given "1-555-123-4567" or "+1 555 123 4567", when it is normalized, then it is "+15551234567"
- [x] Given "555.123.4567" with spaces around it, when it is normalized, then it is "+15551234567"
- [x] Given an international number "+972 50-123-4567", when it is normalized, then it is "+972501234567"

## Reject

- [x] Given an empty phone or only spaces, when it is normalized, then it fails with `phone_missing`
- [x] Given letters or other signs like "555-CALL-NOW" or "555 123 4567 x2", when it is normalized, then it fails with `phone_invalid`
- [x] Given a number without "+" that is not 10 digits or 11 digits starting with 1, when it is normalized, then it fails with `phone_invalid`
- [x] Given a US number whose area code starts with 0 or 1, when it is normalized, then it fails with `phone_invalid`
- [x] Given a "+" number with fewer than 8 or more than 15 digits, or starting with 0, when it is normalized, then it fails with `phone_invalid`
- [x] Given a bracket right after "+" like "+(555) 123-4567", when it is normalized, then it fails with `phone_invalid`
- [x] Given "+1 (555) 123-4567" pasted from contacts, when it is normalized, then it is "+15551234567"

## API schema

- [x] Given a phone field in an API body, when it is parsed with `phoneSchema`, then the value is E.164 and a bad phone fails validation

## Permissions

- None here: a pure helper with no access path. Who may see a phone is checked in the customers
  (B09) and offers (B13) modules

## Out of scope

- National formats of other countries (for example Israeli "050-123-4567"): needs a country per
  business, which the V0 spec does not have yet
- Extensions, letters as digits ("CALL"), the "011" or "00" dial-out prefix
- Formatting for display and customer lookup (B09)
