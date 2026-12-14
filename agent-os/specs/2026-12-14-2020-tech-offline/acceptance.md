# Acceptance: Offline for techs, close outbox (B28)

Source: `reference/v0-acceptance.md` "F15 Offline" (approved by Edan), product spec F15, and
the approved designs in `design/mobile/technician-state-coverage-offline-and-stress-cases/`
(Close job Offline, Job offer Offline). The app has no component test runner (vitest, pure TS),
so each line tests the feature logic the screens and hooks call
(`features/tech-job/close-outbox.test.ts`, `offer.test.ts`). Wiring only (typecheck): the tabs
layout runs the send rounds, the close hook saves through `closeOrSave`.

## F15 Offline (v0-acceptance)

- [x] Given a close sent with no network, when the answer comes back, then the exact body and its Idempotency-Key are saved on the phone and the screen shows "saved"
- [x] Given a saved close, when a send round runs with the network back, then it is sent with the same body and key, removed once closed, and the caller is told which job closed
- [x] Given a saved close, when send rounds run several times (the network fails, the app is reopened, two rounds start at once), then every send uses the same key, a second round never runs while one is running, and the entry leaves only once
- [x] Given two saved closes, when a round finds no network again on the first, then it stops and keeps both, oldest first
- [x] Given a saved close, when the API answers 401, 429, 500 or 503, then it stays waiting for the next round
- [x] Given a saved close, when the API answers that the job changed (409 `illegal_status_change`), 404, the parts question or another error, then it stays as "not sent" with that reason, is not sent again, and leaves only when the tech dismisses it
- [x] Given a person's saved closes, when another person uses the phone, then they see and send none of them
- [x] Given broken or missing saved data, when the list loads, then it is empty and nothing crashes
- [x] Given a close waiting for a job, when its job screen or close screen shows, then the close buttons are replaced by the saved note, so no second close starts
- [x] Given waiting and not sent closes, when Today shows, then it shows how many wait to send and each not sent one with its reason
- [x] Given an offer, when Accept is sent with no network, then the tech stays on the offer, sees "Offers paused while offline. Reconnect before accepting", and nothing is saved or shown as accepted

## Out of scope

- Queued status moves, cached reads, a bar on every tab: B94
- Photos taken offline and sent later: with the close photo (B67)
- Sign out warns when closes still wait: B94
