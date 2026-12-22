# Acceptance: Expo push receipts (B360)

Source: backlog B360 (follow-up of B73, `specs/2026-12-22-1500-real-push`), product-spec F2 and
F17, ADR 0018, Expo receipts docs (see `shape.md`). Each line becomes one test.

## Keep tickets on send

- [ ] Given a push to a person with 2 tokens, when Expo answers 2 ok tickets with ids, then both tickets are kept with the notification's business and their token
- [ ] Given Expo answers one ok ticket and one `DeviceNotRegistered`, when the send ends, then only the ok ticket is kept and the gone token is forgotten
- [ ] Given Expo answers an ok ticket and another error, when the send ends, then the ok ticket is kept before the push fails `unavailable`
- [ ] Given Expo answers no ok ticket, or an ok ticket with no id or a bad id, when the send ends, then nothing is kept for it
- [ ] Given a ticket for a token removed in between, when tickets are kept, then that ticket is skipped and the others are kept
- [ ] Given the same ticket id kept twice, when the second keep runs, then there is still one row
- [ ] Given a ticket whose token now belongs to another person than the notification's, when tickets are kept, then that ticket is skipped (a gone receipt can never forget another person's token)
- [ ] Given keeping the tickets fails after Expo took the push, when the send ends, then it succeeds (no second push from a retry) and one error line has the notification id and count, never a token

## Plan the reads

- [ ] Given a business with a ticket sent 15 minutes ago or more, when the plan runs, then one waiting `messaging.read_push_receipts` item is added for it with payload `{}`
- [ ] Given a business whose tickets are all younger than 15 minutes, or with no ticket, when the plan runs, then no item is added
- [ ] Given a business already has a waiting read item, when the plan runs again, then no second item is added
- [ ] Given the migrations ran, when `cron.job` is read, then `plan-push-receipt-reads` runs `messaging.plan_push_receipt_reads()` at `4-59/15 * * * *`
- [ ] Given a caller, when they add a `messaging.read_push_receipts` item through the queue request path, then it is refused (no `platform.queue_kinds` row)

## Read the receipts

- [ ] Given due tickets, when the read item runs, then one call goes to Expo's getReceipts url with the access token as Bearer and the due ids
- [ ] Given more than 1000 due tickets, when the read item runs, then it reads the 1000 oldest and the rest stay for the next item
- [ ] Given an ok receipt, when the item ends, then that ticket is gone
- [ ] Given a `DeviceNotRegistered` receipt, when the item ends, then the token of that ticket is forgotten (its other tickets go with it) and the person's other tokens stay
- [ ] Given a receipt with another error (`MessageTooBig`, `MessageRateExceeded`), when the item ends, then the ticket is gone, the token stays, and one warn line has the count per error code
- [ ] Given an `InvalidCredentials` or `MismatchSenderId` receipt, when the item ends, then it is logged at error level and reported, with no token, ticket id or message
- [ ] Given a due ticket with no receipt yet, when the item ends, then the ticket stays and is read again next time
- [ ] Given a ticket sent 24 hours ago or more, when the item ends, then it is gone and counted as expired
- [ ] Given no due ticket, when the item runs, then no request goes to Expo
- [ ] Given a business whose only tickets were sent 24 hours ago or more, when the read item runs, then they are gone and counted as expired, no request goes to Expo, and the next plan adds no item
- [ ] Given getReceipts answers 401 or 403, any other status (400, 413, 422, 429, 5xx), an `errors` list or a bad answer, or the network fails or times out, when the item runs, then it throws (`not_allowed` or `unavailable`) so the queue retries, and every ticket stays
- [ ] Given a receipt, when the item logs, then the line holds counts, the queue item id and the business id only: never a token, ticket id, Expo message or person id
- [ ] Given `PUSH_PROVIDER=fake`, when the receipts reader is made, then it is the fake and calls nothing

## Permissions

- [ ] Given the `jovi_api` role or a signed-in person, when they read or write `messaging.push_tickets` directly, then it is refused (RLS on, no policy, no grant)
- [ ] Given a signed-in person, when they call `keep_push_tickets`, `due_push_tickets`, `settle_push_tickets` or `plan_push_receipt_reads`, then it is refused
- [ ] Given `jovi_api` with a caller's claims, when it calls `keep_push_tickets`, `due_push_tickets` or `settle_push_tickets`, then it is refused and nothing changes
- [ ] Given business A's read item, when it settles ticket ids of business B (done or gone), then B's tickets and tokens do not change
- [ ] Given a person deleted their account, when the delete commits, then their tickets are gone with their tokens

## Out of scope

- Sending again after `MessageRateExceeded` or any other error (no retry of a push)
- Alerting the owner or showing push health anywhere (product decision; logs and error reports only)
- Live keys and a real-phone test: B326 (Edan)
- The phone side (B359) and offer buttons (B361)
