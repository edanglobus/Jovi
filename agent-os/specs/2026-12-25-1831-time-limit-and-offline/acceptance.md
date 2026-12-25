# Acceptance: a time limit on calls, offline writes say so

Each line becomes one test with the same words. Limits and words: `shape.md`.

## The time limit (shared client)

- [ ] Given a call with no answer, when `API_LIMIT_MS` is over, then it ends with `service_unavailable`, no status and a cause, and its request is aborted
- [ ] Given a call with no answer, when a moment less than the limit went by, then it still waits
- [ ] Given an answer just inside the limit whose body takes a while more, when the body comes inside its own limit, then the call works
- [ ] Given a good answer whose body never comes, when the limit is over, then it ends with `service_unavailable` and no status, and its request is aborted
- [ ] Given a refusal whose body never comes, when the limit is over, then it keeps its status, and a 401 still signs out
- [ ] Given a token that never comes, when the limit is over, then the call ends with `service_unavailable`, and nothing is sent when the token comes later
- [ ] Given a token read that throws, then the call throws the same error as before (guard)
- [ ] Given a call that timed out, when its answer comes later as a 401, then no one is signed out
- [ ] Given a call that was answered or refused, or found no network, then no timer is left and its request is not aborted
- [ ] Given a once-only call that timed out, when it is sent again with its key, then the same key goes out (guard)
- [ ] Given the web's log in and log out session calls, then their limit is still 10 s (guard)

## A write pressed offline (web)

- [ ] Given the page's query client and no connection, when a write is pressed, then it fails at once and is not left waiting
- [ ] Given that write failed offline, when the connection is back, then it is not sent by itself
- [ ] Given no connection, when Cancel job is confirmed on the page's own client, then the check says why and its button is on again
- [ ] Given no connection, when a page reads, then the read still waits for the connection (guard)
- [ ] Given a session that ended, then the next session's client does the same

## The phone keeps working (guards)

- [ ] Given a status move whose call timed out, then it is saved on the phone and sent in the next round
- [ ] Given a saved close whose call timed out, then the round stops, the close stays, and the next round sends the same key
- [ ] Given a photo waiting and its start call timed out, then the photo stays and is tried again

## Words

- [ ] Given a new job that was created and whose send or assign got no answer, then web and phone say they can't tell if it went out
- [ ] Given a cancel, a customer edit, a join, a hand back or an estimate save on the phone with no answer, then the words of `shape.md` show and none says that nothing was sent or saved

## Permissions

Nothing changes: the API decides on each call. Who sees which button stays as it is.

## Out of scope

- A time limit on file uploads to Storage and on Supabase calls
- Reading again after a write with no answer, and an offline queue on the web
