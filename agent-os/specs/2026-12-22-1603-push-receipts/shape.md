# Shape: Expo push receipts (B360)

## Scope

The second, delayed check of a push. Expo's send answer (a ticket) only says Expo took the
message; whether Apple or Google took it comes later as a receipt. B73 reads only the ticket.
Here the API keeps each ok ticket, a timer reads the receipts about 15 minutes later, forgets
the tokens Expo says are gone (`DeviceNotRegistered`) and logs the other errors. API and
database only; no route, no phone change.

Source: backlog B360 (follow-up of B73, `specs/2026-12-22-1500-real-push` shape "Decisions":
"Expo receipts ... not read yet ... A row for receipts"), product-spec F2 ("Expo Push") and F17,
ADR 0018 (timer jobs: pg_cron plans rows, the API makes the outside call).

## Expo receipts API (docs.expo.dev, read 2026-12-22)

- `POST https://exp.host/--/api/v2/push/getReceipts`, body `{ "ids": [ticket ids] }`, at most
  1000 ids per call (more: `PUSH_TOO_MANY_RECEIPTS`)
- Answer `{ data: { <ticket id>: { status: "ok" } | { status: "error", message, details: { error } } } }`;
  an id with no receipt yet is left out of `data`; a whole-call failure answers `errors: [...]`
- Read about 15 minutes after sending; receipts are cleared after 24 hours
- `Authorization: Bearer <EXPO_ACCESS_TOKEN>` (needed with enhanced push security, which B73 uses)
- Error codes: `DeviceNotRegistered` (stop sending to the token), `MessageTooBig`,
  `MessageRateExceeded`, `MismatchSenderId`, `InvalidCredentials` (keys broken: every push fails)
- `status: "ok"` means Apple or Google took it, not that the person saw it

## Database

Migration `supabase/migrations/20261222160300_push_receipts.sql`.

- Table `messaging.push_tickets`: `id` text primary key (Expo's ticket id, `length 1..100`),
  `business_id` uuid not null (references `identity.businesses`, `on delete restrict`, like
  `platform.queue`; taken from the notification), `token_id` uuid not null (references
  `messaging.push_tokens (id)` `on delete cascade`: a forgotten or removed token takes its
  tickets), `sent_at` timestamptz default `now()`. No token text copied. Index
  `(business_id, sent_at)` and `(token_id)`. RLS on, no policy, no table grant; only the
  functions below touch it. Signal-like: no audit trigger, no soft delete (a ticket lives at
  most 24 hours). Add it to `audit-and-delete.md`
- `messaging.keep_push_tickets(notification uuid, tickets jsonb)` (no caller, `asSystem`,
  granted to `jovi_api`): `tickets` is `[{ id, token }]`; inserts one row per ticket with the
  notification's `business_id` and the token's row id. A token no longer saved, or saved for
  another person than the notification's, is skipped; a ticket id already kept changes nothing
  (`on conflict do nothing`)
- `messaging.plan_push_receipt_reads()` (owner only, run by pg_cron, not definer, like
  `plan_evening_summaries`): one waiting `messaging.read_push_receipts` queue item (payload `{}`,
  no requester, no `platform.queue_kinds` row) per business that has a ticket sent 15 minutes
  ago or more and no waiting item of that kind. Answers rows added
- pg_cron job `plan-push-receipt-reads` at `4-59/15 * * * *` (minutes 4, 19, 34, 49 are free)
- `messaging.due_push_tickets(business uuid, max integer) returns text[]` (no caller): the
  business's ticket ids sent 15 minutes ago or more, oldest first, at most `max` (1000)
- `messaging.settle_push_tickets(business uuid, done text[], gone text[]) returns jsonb` (no
  caller): deletes the business's tickets in `done`; deletes the `messaging.push_tokens` rows
  of the business's tickets in `gone` (their tickets go by cascade); deletes the business's
  tickets sent 24 hours ago or more (Expo cleared them). An id of another business changes
  nothing. Answers `{ forgotten, expired }` counts
- All three no-caller functions refuse a caller's claims (`system only`), like
  `push_tokens_of`; add them to the no-caller list in `rls.md`

## Push port and Expo adapter

- `PushDevices` gains `keepTickets(notificationId, tickets: { ticketId, token }[])`. The Expo
  sender calls it after a send with the ok tickets (ticket `id` present) and before it forgets
  gone tokens or fails on other errors. If it throws, the sender logs (no token) and carries on:
  Expo took the push, a retry would send it twice. No ok ticket: no call. A ticket id that is not a string
  of 1 to 100 characters is not kept
- New port `PushReceipts { read(ticketIds: string[]): Promise<Map<string, PushReceipt>> }`,
  `PushReceipt = { ok: true } | { ok: false; error: string }` (`error` is Expo's
  `details.error`, or `unknown` when missing or not a short word). Never Expo's `message`
- `integrations/push/expo-receipts.ts`: no ids, no call. Else calls in chunks of 1000, header
  Bearer access token, 10 s timeout. Errors: 401/403 `not_allowed`; any other status (400,
  413, 422, 429, 5xx), network, timeout, a bad answer or an `errors` list `unavailable`
  (`PushSendFailed`, no id, token or message in it)
- Fake: `createFakePushReceipts()` answers what the test set, else nothing. `createPushReceipts(config, { fetch? })`
  in `index.ts` picks it by `PUSH_PROVIDER` (the fake sender keeps no tickets)

## Messaging: queue kind `messaging.read_push_receipts`

- Kind in `application/queue-kinds.ts`, payload `{}` (strict)
- Handler `application/push-receipts.ts`: asks `due_push_tickets(business, 1000)`; none: no
  Expo call, settles with empty lists (deletes tickets past 24 hours, which the plan picked) and
  ends. Else `receipts.read(ids)`, then one `settle_push_tickets` call: `ok` and every other
  error go to `done`, `DeviceNotRegistered` to `gone`, ids with no receipt stay (read again next
  time, until 24 hours)
- Logs one info line: counts `ok`, `gone`, `failed`, `waiting`, `expired`, `forgotten`. Other
  errors: one warn line with counts per error code (`{ MessageTooBig: 2 }`); `InvalidCredentials`
  and `MismatchSenderId` log at error level and go to the error reporter (keys broken, every push
  fails). Never a token, ticket id list, message or person id
- A receipts call failure or database error throws: the queue retries; tickets stay
- More than 1000 due: the rest are read by the next planned item (15 minutes later)
- Repo `adapters/db/push-receipts.repo.ts`; `createPushDevices` gains `keepTickets`;
  `server.ts` passes `createPushReceipts(config)` to the handler wiring

## Decisions (autopilot, small and reversible)

- 15 minutes after send and every 15 minutes (Expo's advice); 1000 ids per item (Expo's limit)
- Only `DeviceNotRegistered` forgets a token; other errors are logged, nothing is sent again
- Tickets are kept per business (from the notification) so the queue item has its business

## Touches

`apps/api/src/integrations/push`, `apps/api/src/modules/messaging`, `apps/api/src/server.ts`,
`supabase/migrations` (new file), `supabase/tests`, `agent-os/standards/database`; new table
`messaging.push_tickets`; `platform.queue` rows of a new kind; reads `messaging.push_tokens`,
`messaging.notifications`.

## Out of scope

See `acceptance.md`.
