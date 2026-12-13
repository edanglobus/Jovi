# Acceptance: User phone = verified auth phone (B36)

Each line becomes one pgTAP assertion with the same words, in `supabase/tests/verified_user_phone.sql`.
Sources: `reference/product-spec.md` (phone + SMS code login; invite techs by phone), backlog B36,
B33 spec (`2026-12-13-0640-unique-user-phone`, out of scope).

## Saving a user

- [x] Given an auth user with a verified phone, when an identity user is saved with that phone, then it is saved
- [x] Given an auth user stored by Supabase without the plus, when an identity user is saved with the same number in E.164, then it is saved
- [x] Given an auth user with a verified phone, when an identity user is saved with another phone, then the database rejects it
- [x] Given an auth user whose phone is not verified, when an identity user is saved with that phone, then the database rejects it
- [x] Given a live identity user, when their phone is changed to one their auth user never verified, then the database rejects it
- [x] Given a live identity user, when their name changes, then it is saved

## Following the auth phone

- [x] Given a live identity user, when their auth user verifies a new phone, then the identity user gets the new phone
- [x] Given an auth user whose new phone is not verified yet, when it is saved, then the identity user keeps the old phone
- [x] Given a removed identity user, when their auth user gets a new phone, then the removed row keeps its phone

## Removing a person

- [x] Given a live identity user, when they are removed, then their auth user has no phone and no verified time
- [x] Given a live identity user, when they are removed, then their phone login is gone
- [x] Given a removed person whose auth phone was cleared, when a new person signs up with that phone and is saved, then it is saved
- [x] Given a removed identity user whose auth phone was cleared, when they are restored, then the database rejects it
- [x] Given a removed identity user whose phone is verified again, when they are restored, then it is saved

## Permissions

- [x] Given the phone sync functions, when their grants are checked, then signed-in users and anon cannot run them

## Out of scope

- The neutral invite answer (moves to B08, backlog B45)
- Restore through the API and its 409 answer (restore slice)
- Ending a removed person's sessions, and audit rows for phone changes made inside the database
  (`identity.users` has no business, so no audit trigger): backlog B46
