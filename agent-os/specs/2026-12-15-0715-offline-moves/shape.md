# Shape: Offline status moves and cached reads (B94)

## Scope

The rest of F15 on the tech's phone after B28 (close outbox): "Active jobs and today are cached.
Status, close, photos and parts work offline; a top bar shows 'Offline, 2 actions waiting' and
syncs when back" (product spec F15). This slice: a status move (On the way, Arrived) made with no
network is kept with its key and sent later, in order; today's schedule and the jobs on it can be
read offline; one offline bar on every tab with the waiting count. Mobile app only.

Designs: `design/mobile/today/today-today-empty-and-offline.png` (the bar: "You're offline / Your
updates will send when you're back."), `technician-state-coverage-offline-and-stress-cases/`
(Job status Offline: "Status update pending"), `states-today/today-my-schedule-offline.png` (My
schedule offline card).

## Routes

No new or changed route. Used: `moveJobStatus`, `getMySchedule`, `getJobWork`, `closeJob`.

Checked 2026-12-15: `moveJobStatus` is **not** `idempotent` in the contract and the API claims no
key for it. Sending its current status again answers the job, but a move the job is already
past answers 409 `illegal_status_change` (a move that landed but lost its answer, then the next
one landed too). So on a 409 the round reads the job again (`getJobWork`) and counts the move as
sent when the job is at or past its status. The tech is not told when that happened because the
owner moved the job further: out of scope, see `acceptance.md`. The queue sends a job's moves in order. So the phone makes and keeps a key per
saved move now, and the client sends it once the route takes one. Making the route idempotent is
API work in `apps/api/src/modules/jobs`, which open PR #226 touches: see "Out of scope".

## Decisions (autopilot, small and reversible)

- **What is saved**: a move whose send answered `service_unavailable`. The entry keeps the job,
  the business, the move body (status, and the GPS point if one was read, F3) and a key made on
  the phone (like the close key). Same rules as the B28 close outbox: one list per person in
  device storage, a failed read is retried and never written over, a failed write leaves the list
  as it was and the screen never says "saved"
- **One queue**: moves and closes go in one list, oldest first, so a job's moves are always sent
  before its close. The B28 close list (`jovi.closeOutbox.<user>`) is read into it once, so no
  saved close is lost on update. Expo-sqlite (named in F15) is not needed for one short list; the
  secure-store pattern stays
- **Send rounds**: the B28 rounds (tabs open, back in front, every 30 s while something waits),
  one at a time, oldest first, stop at the first 503 or 401. A move: 200 → removed and its job
  read again; 409 `illegal_status_change` or 404 → "not sent" with the reason, kept until the
  tech dismisses it (the server wins and the tech is told, F15); 429 or 500 → kept, the next
  entry still sent. A close behind a waiting or "not sent" move of the same job is not sent
- **Job screen while a move waits**: shows the Job status Offline card ("Status update pending.
  You marked this job On the way. It will sync when a connection returns."; the app's own status
  words, not the design's "En route") above the saved job. The next step shows from the saved
  status, so a tech can mark Arrived and then close offline. The design's "Open saved job
  details" button is not needed: the details are under the card
- **Cached reads**: the last good answer of `getMySchedule`, and of `getJobWork` for each job on
  it once opened, are kept per person in the same device storage (they hold addresses and phones:
  secure store, never plain files). A read that answers `service_unavailable` shows the saved
  copy under the My schedule offline card; with no saved copy the screen keeps today's offline
  state. Kept 24 h at most from saving (product-spec 8.6: address and phone from accept until
  24 h after close; a copy is saved only while its job is active, so close comes later). A closed job (done, canceled) is not saved and its copy leaves; a saved time ahead of now
  (clock turned back) counts as too old; a read that ends after sign out saves nothing. Wiped on
  sign out (awaited), and at start once the session loads for anyone not signed in, from an index
  of who has saved reads, so a kill or crash never leaves them. Never shown to another person. Only jobs on the saved schedule are
  kept. TanStack Query persist (F15) is not added: two reads fit a small helper with no new
  dependency
- **Offline signal**: the app is offline when the last API call answered `service_unavailable`,
  online again at the next answer from the API. No `@react-native-community/netinfo` (a new
  native module needs a new dev client); the 30 s rounds already try again
- **The bar**: one bar under the title of every tab (Today, Jobs, Money, Me) in `TabScreen`, from
  the design: "You're offline" and "Your updates will send when you're back.", plus "N waiting"
  when moves or closes wait (product spec: "Offline, 2 actions waiting"). Online with items
  waiting: only "N waiting to send". Online with none: no bar. It takes over the B28 count line;
  the "not sent" rows with Dismiss stay on Today
- **Owner moves**: an owner moving a job from the board is not queued (F15 is for techs)

## Touches

`apps/mobile/src/features/tech-job`, `features/my-schedule`, `features/shell`, `features/auth`
(offline signal, sign-out clear), `apps/mobile/src/app/(tabs)`, `apps/mobile/src/app/job`,
`apps/mobile/src/i18n`. No API, no tables. Not `new-job`, `customers`, `history` (B84).
