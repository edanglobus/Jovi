# Acceptance: Real push with Expo (B73)

Source: backlog B73 (from B21), product-spec F17 and F2, specs `2026-12-14-0900-notifications`
and `2026-12-18-2232-offer-push-area` (see `shape.md`). Each line becomes one test.

## Save and remove a push token

- [ ] Given a signed-in person, when they save an Expo push token, then the answer is 204 and their next push goes to that token
- [ ] Given a person saved a token, when they save the same token again, then the answer is 204 and they still have one row for it (only `updated_at` moves)
- [ ] Given person A saved a token, when person B saves the same token (same phone, new log in), then the token is B's only: A's pushes no longer go to it
- [ ] Given a person has 10 tokens, when they save an 11th, then the oldest (by `updated_at`) is gone and they keep 10
- [ ] Given a person saved a token, when they remove it, then the answer is 204 and their pushes no longer go to it
- [ ] Given person A saved a token, when person B removes that token, then the answer is 204 and A still gets pushes on it
- [ ] Given a token no one saved, when a person removes it, then the answer is 204 and nothing changes
- [ ] Given a token that is not `ExponentPushToken[...]` or `ExpoPushToken[...]` (or a missing or too long one), when it is saved or removed, then the answer is 400 `validation_failed` and nothing is saved
- [ ] Given a person with no business (no membership), when they save a token, then the answer is 204 (a token is not business data)
- [ ] Given a person deleted their account, when the delete commits, then their push tokens are gone
- [ ] Given a person deleted their account, when a token is saved with their claims, then it is refused and nothing is saved

## Send through Expo

- [ ] Given `PUSH_PROVIDER=expo` and an `EXPO_ACCESS_TOKEN`, when the push sender is made, then it is the Expo adapter (no more "not built" refusal)
- [ ] Given `PUSH_PROVIDER=expo` and no `EXPO_ACCESS_TOKEN`, when the config loads, then it fails naming `EXPO_ACCESS_TOKEN` and not its value
- [ ] Given a person with 2 tokens, when a push is sent to them, then one request goes to Expo's send url with the access token as Bearer and one message per token
- [ ] Given a person with no token, when a push is sent to them, then no request goes to Expo and the send succeeds (the center row stays)
- [ ] Given a push with text, when it is sent, then each message has that title and body, `sound` default and `data` with `notificationId`, `category` and `jobId`
- [ ] Given a push with text null, when it is sent, then the title is the category's words (as the app shows them) and the body is empty
- [ ] Given a `job_offer` push, when it is sent, then each message has `interruptionLevel` `time-sensitive`, `priority` high and `channelId` `job_offers`
- [ ] Given a push of any other category, when it is sent, then `interruptionLevel` is `active`, `priority` default and `channelId` is that category's channel from `pushChannelOf`
- [ ] Given Expo answers a ticket with `DeviceNotRegistered` for one token, when the send ends, then that token is forgotten and the other stays
- [ ] Given Expo answers a ticket with an error other than `DeviceNotRegistered`, when the send ends, then gone tokens are forgotten first and the push fails `unavailable`, holding no ticket message or token
- [ ] Given Expo answers fewer tickets than tokens, when the send ends, then the push fails `unavailable`
- [ ] Given Expo answers 400, 401 or 403, 429 or 5xx, or the network fails or times out, when a push is sent, then it fails with `rejected`, `not_allowed` or `unavailable`, and the error holds no token, title or body
- [ ] Given a failed push during an offer, when the offer pushes run, then the failure is reported and the other techs still get theirs (as today)
- [ ] Given the push channels, when the phone and API read `pushChannels` and `pushChannelOf`, then every category has one channel and `job_offer` alone is in `job_offers`

## Permissions

- [ ] Given no sign in, when a push token is saved or removed, then the answer is 401 `not_signed_in`
- [ ] Given any role (owner, tech, manager) in business A or B, when they save or remove their own token, then it works the same: the token is theirs, not the business's
- [ ] Given the `jovi_api` role or a signed-in person, when they read or write `messaging.push_tokens` directly, then it is refused (no grant, RLS on, no policy)
- [ ] Given a signed-in person, when they call `messaging.push_tokens_of` or `messaging.forget_push_tokens`, then it is refused (no-caller functions, `jovi_api` via `asSystem` only)
- [ ] Given `jovi_api` with a caller's claims, when it calls `messaging.push_tokens_of` or `messaging.forget_push_tokens`, then it is refused and nothing changes
- [ ] Given `messaging.push_tokens`, when its foreign key to `identity.users` is read, then it is `on delete restrict`; `push_tokens_of` reads through `push_tokens_user_updated` (hot query plans)

## Out of scope

- Phone side (new row): add `expo-notifications`, ask permission after the explainer (B74
  screen), save the token on log in and app start, remove it on log out, create the 3 Android
  channels from `pushChannels`, iOS time-sensitive entitlement, open the job on tap
- Expo receipts (the delayed second check, `DeviceNotRegistered` found later): new row
- Accept / Can't buttons on the offer push (F2 "notification actions"): new row with the phone side
- Live keys, the Expo access token in Secret Manager and a real-phone test: B326 (Edan)
- Words per language (the app is English for the pilot)
- Product questions for Edan (needs-edan): channel names and grouping (`job_offers`, `jobs`,
  `updates`) shown in Android settings; is 10 phones per person right
