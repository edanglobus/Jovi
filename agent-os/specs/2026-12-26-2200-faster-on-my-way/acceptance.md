# Acceptance: faster On my way

Each line becomes one test with the same words. Tests are written before code.

- [x] Given the phone has a place from the last 15 seconds, when the person taps On the way, then it is sent and no new reading is waited for
- [x] Given the phone has a place from the last 15 seconds, when the person taps Arrived, then a new reading is sent and the old one is never asked for
- [x] Given the person allowed location just now, when the move is sent, then its place is a new reading, never one from before they said yes
- [x] Given the phone has no such place, or fails to give it, when the person taps On the way, then a new reading is sent
- [x] Given the phone doesn't answer with its place in half a second, when the person taps On the way, then a new reading is sent
- [x] Given location was off and the person allowed it in the phone's settings, when they tap On the way in the next 15 seconds, then a new reading is sent; later a recent place may be
- [x] Given location was allowed before the app opened, when the person taps On the way first, then a recent place may be sent
- [x] Given a place from the phone, when it is asked for, then at most 15 seconds old and good to 100 meters is asked
- [x] Given On my way for the first time, then the explainer says the place can be up to 15 seconds old (`job-page-states.test.ts`)
- [x] Given the Privacy page, then it says the same (`legal.dom.test.tsx`)

## Permissions

- [x] Location refused, never asked or not there: every test of `../2026-12-14-2355-status-gps` passes unchanged
