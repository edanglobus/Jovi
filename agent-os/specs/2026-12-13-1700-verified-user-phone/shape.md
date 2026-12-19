# Shape: User phone = verified auth phone (B36)

## Scope

Login is phone + SMS code (`reference/product-spec.md` 2) and invites find people by phone (F18,
B08). So the phone on `identity.users` must be the phone the person proved by SMS, and a removed
person must free the number end to end. Follow-up from B33 reviews.

- Saving a live user checks the phone against the verified `auth.users` phone, so no row can claim
  a number its person never verified (insert, phone change, restore)
- When the person verifies a new phone in Supabase Auth, `identity.users.phone` follows
- Removing a person (`deleted_at` set) clears the phone in `auth.users`, so Supabase lets the
  number sign up again (auth phones are unique there too)

## Decisions

- Supabase stores `auth.users.phone` without the `+` (`15551234567`); compare as `'+' || digits`.
  An empty string counts as no phone
- "Verified" = `auth.users.phone_confirmed_at is not null`
- A mismatch is rejected (check violation, 23514), never silently rewritten: the API must not be
  able to save a phone nobody verified
- The check runs on insert, on a phone change and on restore, not on other updates of a live row
- Sync from auth skips removed rows: their phone stays for history (B33 frees it by the index)
- Removing also deletes the person's `auth.identities` row with provider `phone`: it keeps the
  number, and Supabase may key phone logins by it
- "Verified" is `phone_confirmed_at`, which is not tied to the current number. Users change their
  phone only through Supabase's SMS flow, so that holds; any admin call that sets `phone` must also
  set `phone_confirm` (rule for the API's future auth admin adapter)
- An error in the sync from auth fails Supabase's verify on purpose: the phones never drift apart
- The trigger functions are `security definer` with `search_path = ''` and nobody may run them
  directly. On hosted Supabase they run as the migration owner, which may update `auth.users`
  (the documented profile-sync pattern); confirm on the first hosted project (B31), together
  with SMS confirmations on (`phone_confirmed_at` must mean a real SMS check)

## Out of scope

- The neutral invite answer that hides whether a phone has an account: it needs the invite API,
  so it moves to B08 (new backlog row B45 keeps it visible)
- Restore through the API and its 409 (restore slice)
- Ending a removed person's sessions, and audit rows for the phone changes the database makes
  itself (`identity.users` has no business, so no audit trigger): new backlog row B46
