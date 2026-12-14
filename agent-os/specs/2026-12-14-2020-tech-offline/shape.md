# Shape: Offline for techs, close outbox (B28)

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
  sees or sends it. No age limit: it is money, so it never drops on its own
- **When it sends**: when the tabs open, when the app comes back to the foreground, and every
  30 s while the app is open and something waits. One send round at a time; a round sends the
  entries oldest first and stops at the first one that still has no connection
- **Answers**: closed → removed, the job and balance read again. No connection, 401, 429 or a
  server error (500, 503) → kept for the next round. Any other answer (the job changed, 404, the
  parts question, a bad body) → kept as "not sent" with the reason, until the tech dismisses it;
  the server wins and the tech is told (F15)
- **Screens**: after a close is saved the close screen shows the design's Offline card
  ("Saved on this phone. It sends when you're back online.") and Back to Today. While a close
  for a job waits, its job screen shows that note instead of Close job and Customer canceled,
  so no second close with a new key can start; opening the close screen again shows the saved
  card. Today shows "1 close waiting to send" (or N) and each "not sent" one with its reason
  and Dismiss
- **Accept offline**: the offer screen says "Offers paused while offline. Reconnect before
  accepting: you can't reserve this offer offline." (design Job offer Offline), stays on the
  offer and saves nothing. Accept is never queued
- **No network library**: a failed fetch already answers `service_unavailable`; retrying on
  foreground and on a timer needs no new dependency (`@react-native-community/netinfo` can come
  with B94 if the bar needs it)
