# Shape: Real push with Expo (B73)

## Scope

The API side of real push: the Expo adapter behind the push port (`integrations/push`), the
caller's push tokens (save and remove), iOS time-sensitive offers and Android channels. Live
keys (Apple push key, Firebase, Expo access token in the secret store) are B326 (Edan); here
the adapter works with config and a fake `fetch`, no real credentials.

Source: backlog B73 (from B21), product-spec F17 ("iOS time-sensitive for offers, separate
Android channels"), F2 ("Expo Push (APNs, FCM)"), section 9 ports (`PushProvider`),
`agent-os/specs/2026-12-14-0900-notifications` (push port, `PUSH_PROVIDER=expo` refused until
B73), `2026-12-18-2232-offer-push-area` (B208 offer words on a locked phone).

## Phone side: not in this item (choice)

`apps/mobile` has no `expo-notifications` yet. Adding it means a native module, a lockfile
change, the iOS time-sensitive entitlement and Android channel setup in `app.config`, and an
EAS build to test, none of which can be checked without B326's keys. So this item is the API
only; the phone part is a new row (see `acceptance.md` Out of scope). The channel ids and names
are in `@jovi/shared` (`pushChannels`, `pushChannelOf`) so the phone creates the same ones.

## Routes (new)

| Method | Path                     | Access      | Answer | Errors                  |
| ------ | ------------------------ | ----------- | ------ | ----------------------- |
| POST   | `/v1/push-tokens`        | `signed_in` | 204    | 400 `validation_failed` |
| POST   | `/v1/push-tokens/remove` | `signed_in` | 204    | 400 `validation_failed` |

Contract (written in `packages/shared/src/contract/messaging.ts`, exported from `@jovi/shared`):
`registerPushToken`, `removePushToken` (body `{ token }`), `pushTokenSchema`
(`ExponentPushToken[...]` or `ExpoPushToken[...]`), `pushChannels`, `pushChannelOf`. Both use
`noBusinessCheck` (the token is the caller's own, across businesses, like `deleteMyAccount`).
Not in `messagingRoutes` yet: `test-writer` adds both with the red tests and runs `pnpm contract`.

Token in the body, never the path: paths are logged. No route reads tokens back.

## Database

Migration `supabase/migrations/20261222150000_push_tokens.sql` (B332 in #631 uses `...14xxxx`;
newest on `pre-develop` is `20261222133000`; check again before the build commit).

- Table `messaging.push_tokens`: `id` uuid v7, `user_id` (references `identity.users`),
  `token` text unique, `created_at`, `updated_at` (last time the phone sent it). No
  `business_id`: a token is the person's, for all their businesses (like `audit.login_events`).
  RLS on, no policy, no table grant; only definer functions touch it. No audit trigger and no
  soft delete: no business data, nothing to restore (a phone sends its token again on start).
  Add it to the "no `business_id` on purpose" list in `standards/database/rls.md` and the
  signal-like list in `audit-and-delete.md`
- `messaging.register_push_token(token text)`, caller (`asCaller`, `auth.uid()`): insert, or
  move the row to the caller and set `updated_at`; then keep the caller's 10 newest, delete older
- `messaging.remove_push_token(token text)`, caller: delete only the caller's row; no row, no error
- `messaging.push_tokens_of(person uuid) returns text[]`, no caller (`db.asSystem` only, granted
  to `jovi_api`): the person's tokens, none when `identity.users.deleted_at` is set
- `messaging.forget_push_tokens(tokens text[])`, no caller (`db.asSystem` only): delete them
  (Expo said the phone is gone)
- Trigger on `identity.users` after `deleted_at` is set (account deleted, B323): delete the
  person's tokens. Owned by this migration, no identity function changes

## Push port and Expo adapter

- Port stays `send(message: PushMessage): Promise<void>`; callers and the fake don't change.
  New port in `integrations/push/port.ts`:
  `PushDevices { tokensOf(userId): Promise<string[]>; forget(tokens: string[]): Promise<void> }`.
  Messaging implements it (`createPushDevices(db)`, exported from `modules/messaging/index.ts`,
  `asSystem` calls); `server.ts` passes it to `createPushSender(config, { devices, fetch? })`.
  The integration imports no module
- `integrations/push/expo.ts`: no tokens, no call. Else one `POST
  https://exp.host/--/api/v2/push/send`, a JSON array with one message per token (max 10, under
  Expo's 100), header `authorization: Bearer <EXPO_ACCESS_TOKEN>`, 10 s timeout:
  - `to`, `title`, `body` (text, or the category words below when text is null), `data:
    { notificationId, category, jobId }` (the tap opens the job), `sound: "default"`,
    `channelId: pushChannelOf[category]`
  - `job_offer`: `priority: "high"`, `interruptionLevel: "time-sensitive"`; others `priority:
    "default"`, `interruptionLevel: "active"`
  - A ticket with `details.error = "DeviceNotRegistered"`: that token goes to
    `devices.forget`. Other ticket errors are reported by the caller like a failed send
  - HTTP 400/413/422: `PushSendFailed("rejected")`; 401/403: `"not_allowed"`; network, timeout,
    429, 5xx or a bad answer: `"unavailable"`. The error holds no token, text or body
- Words for text null (the phone runs no code for a locked-screen push): title is the category
  words the app shows (`notifications.category.*` in `apps/mobile/src/i18n/en.ts`), body empty.
  Kept in `integrations/push/words.ts` (a `Record<NotificationCategory, string>`, so a new
  category fails typecheck until it has words). Same English as the app today
- Nothing in the adapter logs a token, a title or a body

## Config

- `PUSH_PROVIDER` (`fake` | `expo`, exists)
- `EXPO_ACCESS_TOKEN` new, optional, secret store; required with `PUSH_PROVIDER=expo` (Expo
  "enhanced push security" on, so a leaked token alone can't push as Jovi). Min 20 characters.
  In `.env.example` empty, with a comment

## Decisions (autopilot, small and reversible)

- Channels: 3 (`job_offers` max, `jobs` high, `updates` default); mapping in `pushChannelOf`.
  Edan asked to confirm names and grouping (needs-edan)
- 10 tokens per person; a token moves to whoever registered it last
- Expo receipts (the second, delayed check) are not read yet: only the send ticket's
  `DeviceNotRegistered`. A row for receipts
- Any other ticket error, or fewer tickets than tokens, fails the push `unavailable` (after the
  gone tokens are forgotten); the ticket's message is never kept

## Risks

- A known token can be moved to another signed-in person (register moves it to the last
  caller). One phone, one person: the worst case is that the first person stops getting pushes
  on that phone (DoS only, no data shown). Accepted; tokens are never logged or shown

## Follow-up rows (added by the run's bookkeeping, listed here so they are not lost)

- Phone side: register the token on log in and app start, remove on log out, create the
  Android channels from `pushChannels`
- Expo receipts (the delayed check)
- Accept / Can't buttons on the offer push

## Touches

`packages/shared/src/contract/messaging.ts`, `packages/shared/src/index.ts`,
`apps/api/openapi.yaml`, `apps/api/src/integrations/push`, `apps/api/src/modules/messaging`,
`apps/api/src/platform/config.ts`, `apps/api/src/server.ts`, `.env.example`,
`supabase/migrations` (new file), `supabase/tests`, `agent-os/standards/database`; new table
`messaging.push_tokens`; trigger on `identity.users` (no column or function of identity changes).

## Out of scope

See `acceptance.md`.
