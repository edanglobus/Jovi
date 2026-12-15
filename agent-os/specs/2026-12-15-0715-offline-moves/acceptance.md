# Acceptance: Offline status moves and cached reads (B94)

Source: product spec F15 ("Active jobs and today are cached. Status, close, photos and parts work
offline; a top bar shows 'Offline, 2 actions waiting' and syncs when back ... local action queue
with an idempotency key per action ... on conflict the server wins and the tech is told what
changed"), `reference/v0-acceptance.md` F15, and the approved designs named in `shape.md`. The
app has no component test runner, so each line tests the feature logic the screens and hooks call
(`features/tech-job/*.test.ts`, `features/my-schedule/*.test.ts`, `features/shell/*.test.ts`).

## Queued moves

- [ ] Given a status move sent with no network, when the answer comes back, then the move body and a key made on the phone are saved and the job screen shows "Status update pending" with the status
- [ ] Given a saved move, when a send round runs with the network back, then it is sent with the same body and key, removed once moved, and its job is read again
- [ ] Given a saved move, when send rounds run several times (no network, app reopened, two rounds at once), then every send uses the same key and the entry leaves only once
- [ ] Given a saved On the way, when the tech marks Arrived offline, then both are saved and sent in that order
- [ ] Given a saved move and a saved close for the same job, when a round runs, then the move is sent before the close, and the close is not sent while that move waits or was not sent
- [ ] Given a saved move, when the API answers 409 `illegal_status_change` or 404, then it stays as "not sent" with that reason, is not sent again, and leaves only when the tech dismisses it
- [ ] Given a saved move, when the API answers 401, 429, 500 or 503, then it stays waiting for the next round
- [ ] Given closes saved by B28 on the phone, when the app updates, then they are in the one list and are still sent
- [ ] Given a person's saved moves, when another person uses the phone, then they see and send none of them
- [ ] Given broken or missing saved data, when the list loads, then it is empty and nothing crashes

## Cached reads

- [ ] Given a schedule read once, when it is read again with no network, then the saved schedule shows under the offline card
- [ ] Given a job on the saved schedule read once, when its job screen opens with no network, then the saved job shows and its next step can be marked
- [ ] Given no saved schedule, when it is read with no network, then the offline state shows as today
- [ ] Given saved reads, when the person signs out or another person signs in, then none of them shows

## Offline bar

- [ ] Given the last API call found no network, when any tab shows, then the bar says "You're offline" and "Your updates will send when you're back"
- [ ] Given 2 moves or closes waiting, when the bar shows, then it says "2 waiting"
- [ ] Given an answer from the API after being offline, when the tabs show, then the bar shows only the waiting count, or nothing when none wait

## Permissions

- [ ] Given a tech's saved moves and reads, when a different user signs in on the phone, then they are not shown or sent (the API's own job checks stay: a tech gets 404 for another tech's job)

## Out of scope

- Move route takes an Idempotency-Key (contract `idempotent: true`, key claimed in the move's
  transaction): API work in `apps/api/src/modules/jobs`, after PR #226. Suggested row: "Status
  move takes an Idempotency-Key, phone sends its saved key (F15; B94)"
- Sign out warns when closes or moves still wait: not in the product spec or V0 acceptance,
  needs Edan (what the warning says, and whether sign out is blocked, or drops or keeps them)
- Photos and parts offline: with the close photo (B67) and inventory
- Owner moves from the board offline: F15 is for techs
- Cached reads beyond today's schedule and its jobs (money, history, offers)
