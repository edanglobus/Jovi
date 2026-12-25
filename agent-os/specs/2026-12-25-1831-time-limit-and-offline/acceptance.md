# Acceptance: a time limit on calls, offline writes say so

Each line becomes one test with the same words. Limits and words: `shape.md`.

## The time limit (shared client)

- [x] Given a call with no answer, when `API_LIMIT_MS` is over, then it ends with `service_unavailable`, no status and a cause, and its request is aborted
- [x] Given a call with no answer, when a moment less than the limit went by, then it still waits
- [x] Given an answer just inside the limit whose body takes a while more, when the body comes inside its own limit, then the call works
- [x] Given a good answer whose body never comes, when `BODY_LIMIT_MS` is over, then it ends with `service_unavailable` and no status, and its request is aborted
- [x] Given a refusal whose body never comes, when the limit is over, then it keeps its status, and a 401 still signs out
- [x] Given a 401 whose body never comes, when a session of this tab made the call, then the session ends at once, and the call still answers its 401 when the body does
- [x] Given a token that never comes, when the limit is over, then the call ends with `service_unavailable`, and nothing is sent when the token comes later
- [x] Given a token read that throws, then the call throws the same error as before (guard)
- [x] Given a call that timed out, when its answer comes later as a 401, then no one is signed out
- [x] Given a call that was answered or refused, or found no network, then no timer is left and its request is not aborted
- [x] Given a once-only call that timed out, when it is sent again with its key, then the same key goes out (guard)
- [x] Given the web's log in and log out session calls, then their limit is still 10 s (guard)

## A write pressed offline (web)

- [x] Given the page's query client and no connection, when a write is pressed, then it fails at once and is not left waiting
- [x] Given that write failed offline, when the connection is back, then it is not sent by itself
- [x] Given no connection, when Cancel job is confirmed on the page's own client, then the check says why (it can't tell if it was canceled, check the connection) and its button is on again
- [x] Given no connection, when a page reads, then the read still waits for the connection (guard)
- [x] Given a session that ended, then the next session's client does the same

## The phone keeps working (guards)

- [x] Given a status move whose call timed out, then it is saved on the phone and sent in the next round
- [x] Given a saved close whose call timed out, then the round stops, the close stays, and the next round sends the same key
- [x] Given a photo waiting and its start call timed out, then the photo stays and is tried again

## Words

- [x] Given a new job that was created and whose send or assign got no answer, then web and phone say they can't tell if it went out
- [x] Given a cancel, a customer edit, a join, a hand back or an estimate save on the phone with no answer, then the words of `shape.md` show and none says that nothing was sent or saved
- [x] Given an accepted offer or a notification switch on the phone, or a job edit, a money correction or the set up techs step on the web, with no answer, then it says we can't tell if it worked, not that it did not save
- [x] Given a settle up on web or phone with no answer, then it says we can't tell, and the balances are read again without waiting for them

## Permissions

Nothing changes: the API decides on each call. Who sees which button stays as it is.

## Out of scope

- A time limit on file uploads to Storage and on Supabase calls
- Reading again after a write with no answer (but a settle up), and an offline queue on the web
