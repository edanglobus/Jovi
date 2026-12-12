# Shape: Phone to E.164 normalizer (B02)

## Scope

One function that turns a phone typed by a person into E.164 (`+15551234567`), so customers
(B09), invites (B08) and login all key on the same string. "(555) 123-4567" and "5551234567"
become the same customer (V0 acceptance F1).

## Decisions

- Lives in `packages/shared`: the app formats while typing and the API stores and looks up, and
  both must agree. Pure, no I/O
- Hand-written, no phone library: the pilot is US only and the rules are short (10 digits, or 11
  starting with 1; area code starts with 2-9). The exchange is not checked, because the V0
  example "(555) 123-4567" has an exchange starting with 1. A library is a later swap behind the
  same function if more countries come
- A number that starts with `+` is taken as already international: digits only, 8 to 15, first
  digit not 0. `+1` numbers also pass the US rules. A bracket right after `+` fails:
  "+(555) 123-4567" is most likely a US typo, and guessing would store a wrong phone. "+1 (555)
  123-4567", as contacts apps paste it, passes (AI review). "(+1) 555 123 4567" passes too on
  purpose: the brackets wrap the country code, not an area code, so nothing is guessed
- Spaces, dashes, dots and parentheses are ignored. Anything else (letters, `#`, `x`) fails. Input
  made only of separators, like "()", is `phone_invalid`, not missing
- Returns `Result<PhoneE164, PhoneError>` with codes `phone_missing` and `phone_invalid`
  (`standards/global/errors.md`). `phoneSchema` (zod) wraps it for API bodies: a plain message ("Enter a valid phone number")
  that is safe to show, with the code in the issue's `params.code`
- `PhoneE164` is a branded string, like `Cents`, so a raw string can't be stored by mistake

## Context

Source: `agent-os/product/reference/v0-acceptance.md` F1 ("Phones are always stored as E.164")
and `product-spec.md` F1 (customers keyed by E.164 phone).
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-12.
