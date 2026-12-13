# Shape: Unique live phone per person (B33)

## Scope

One person, one phone. Login is phone + SMS code (`reference/product-spec.md` 2, "Phone number +
SMS code login"), and the owner invites techs by phone (product-spec onboarding, "invite techs by
phone"; B08). Invites must find exactly one person for a phone, so two live `identity.users` rows
must never share a phone.

- A partial unique index on `identity.users (phone)` where `deleted_at is null`
- A removed person (`deleted_at` set) frees the phone, so the number can sign up again

## Decisions

- "Live" = `deleted_at is null`, the same rule as every other partial unique index in identity
- The phone is already E.164 (check constraint, B03), so the plain text value is the key
- No change to `auth.users`: Supabase already keeps auth phones unique
