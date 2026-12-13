# Acceptance: Unique live phone per person (B33)

Each line becomes one pgTAP assertion with the same words, in `supabase/tests/identity_schema.sql`.
Sources: `reference/product-spec.md` (phone + SMS code login; invite techs by phone), backlog B33.

## Users

- [x] Given a live user with a phone, when another user is saved with the same phone, then the database rejects it
- [x] Given a removed user with a phone, when a new user is saved with the same phone, then it is saved
- [x] Given a live user with a phone, when a second user is changed to that phone, then the database rejects it

## Out of scope

- Finding a user by phone and the invite flow (B08)
- Keeping `identity.users.phone` equal to the verified auth phone, clearing the auth phone on
  remove, and a neutral invite answer that hides whether a phone has an account (B36)
- Merging two accounts or moving a phone between people: a product call when it comes up
