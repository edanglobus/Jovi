# Shape: Offline for techs, close outbox (B28)

> 2026-12-14: the owner web is now its own app, `apps/web` (ADR 0016). Notes here about an
> "owner web build" of this Expo app no longer apply.

## Scope

F15's V0 acceptance on the tech's phone: a close sent with no network is kept on the phone and
sent by itself, exactly once, when the network is back; accepting an offer with no network says
clearly that it needs a connection and records nothing. Design:
`design/mobile/technician-state-coverage-offline-and-stress-cases/` (Close job Offline,
Job offer Offline). The rest of F15 (queued status moves, cached reads, a bar on every tab) is
B94.

## Routes

No new or changed API route. Used: `closeJob` (B16, idempotent: same key, one close), whose
Idempotency-Key is claimed in the close's own transaction (`platform/idempotency.ts`), so a
repeat gets the first answer.

## Decisions (autopilot, small and reversible)

- **What is saved**: only a close whose send failed with no connection (`service_unavailable`).
  The saved entry is the exact body and the Idempotency-Key that were just sent, so if the first
  send did reach the API, the later one gets the first answer and nothing closes twice
- **Where**: one list per person in device storage (secure-store, chunked; web: the tab's
  session storage), key `jovi.closeOutbox.<user>`. Someone else signing in on the phone never
  sees or sends it. No age limit: it is money, so it never drops on its own. A read that fails
  (locked keychain) is tried again and nothing is written over it; a failed write leaves the list
  as it was and the screen says offline, never "saved". Product spec F15 names expo-sqlite for
  the queue: one short list of closes fits the secure-store pattern the New job draft already
  uses (no new native module); B94 can move to expo-sqlite when status moves join the queue
- **Who sends**: a round sends only while the person who saved the closes is still signed in
  (checked before each send), since the API client sends the token signed in now
- **When it sends**: when the tabs open, when the app comes back to the foreground, and every
  30 s while the app is open and something waits. One send round at a time; a round sends the
  entries oldest first and stops at the first one with no connection or no session (503, 401)
- **Answers**: closed → removed, the job and balance read again. No connection or 401 → kept,
  round stops. 429 or 500 → kept for the next round, and the next close is still sent. Any other answer (the job changed, 404, the
  parts question, a bad body) → kept as "not sent" with the reason, until the tech dismisses it;
  the server wins and the tech is told (F15)
- **Screens**: after a close is saved the close screen shows the Offline card from the design,
  with its money ("Cash payment of $185.00 is saved on this phone") and Back to Today in place
  of the design's "View saved payment" (the card already shows what was saved). It keeps the
  card after a round sends it. While a close
  for a job waits, its job screen shows that note instead of Close job and Customer canceled,
  so no second close with a new key can start; opening the close screen again shows the saved
  card. Until the saved list was read once, the job screen shows no close buttons. Today shows
  "1 close waiting to send" (or N) and each "not sent" one with its amount and method (or
  "Customer canceled"), its reason and Dismiss
- **Accept offline**: the offer screen says "Offers paused while offline. Reconnect before
  accepting: you can't reserve this offer offline." (design Job offer Offline), stays on the
  offer and saves nothing. (Since B604 the words are `common.noAnswer`: it may have worked.) Accept is never queued. A one-line message like the other answers on
  that screen, not the design's full card and "Check connection" button (B94 brings the
  offline bar)
- **No network library**: a failed fetch already answers `service_unavailable`; retrying on
  foreground and on a timer needs no new dependency (`@react-native-community/netinfo` can come
  with B94 if the bar needs it)
