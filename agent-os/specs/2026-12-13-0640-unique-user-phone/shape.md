# Shape: Unique live phone per person (B33)

## Scope

One person, one phone. Login is phone + SMS code (`reference/product-spec.md` 2, "Phone number +
SMS code login"), and the owner invites techs by phone (product-spec onboarding, "invite techs by
phone"; B08). Invites must find exactly one person for a phone, so two live `identity.users` rows
must never share a phone.

- A partial unique index on `identity.users (phone)` where `deleted_at is null`
- A removed person (`deleted_at` set) frees the phone in `identity.users`. End to end it is not
  free yet: Supabase keeps `auth.users.phone` unique, so "remove person" must also clear the auth
  phone (B36)

## Decisions

- "Live" = `deleted_at is null`, the same rule as every other partial unique index in identity
- The phone is already E.164 (check constraint, B03), so the plain text value is the key
- No change to `auth.users`: Supabase already keeps auth phones unique
- `identity.users.phone` is not yet tied to the verified `auth.users.phone`. Invites (B08) will
  look people up by it, so B36 keeps them in sync and keeps lookups from revealing that a phone
  has an account (one neutral answer)
- Restoring a removed person (30-day restore) fails with 23505 if the phone was reused meanwhile.
  The restore slice must answer with a clear 409, and the API maps 23505 to B36's neutral answer
