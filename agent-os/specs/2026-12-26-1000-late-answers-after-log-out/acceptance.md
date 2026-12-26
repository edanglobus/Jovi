# Acceptance: an answer that lands after log out is dropped (B697)

Sources: `reference/product-spec.md` 8.6 (the phone's cache is wiped on sign out) and F15 (saved closes are sent once), and the
approved rule of `2026-12-22-1100-clear-reads-on-sign-out` ("Answers still on their way").

## The API client

- [x] Given a call on its way, when the person logs out before an OK answer, then the call answers a `session_ended` failure
- [x] Given a call on its way, when the person logs out before a refusal, then the call answers `session_ended`, not the refusal
- [x] Given a call on its way, when the same person logged out and in again, or someone else signed in, then the call answers `session_ended`
- [x] Given a call that waits for its token, when someone else signs in first, then nothing is sent with their token and the call answers `session_ended`
- [x] Given a 401 for the call's own token that ends the session, then the call still answers its 401
- [x] Given a call that waits for its token, when its person logs out first, then it goes out with no token and the call answers `session_ended`, not that 401
- [x] Given a call on its way, when the person logs out and then a 401 for their token lands, then the call answers `session_ended`
- [x] Given a call on its way, when only the token is refreshed, then the answer comes as it is
- [x] Given nobody signed in, when a person logs in during a call, then the answer comes as it is
- [x] Given a call that finds no network, when the session ended, then the offline bar still hears of it
- [x] Given the delete of the account on its way, when the session ends first, then its real answer comes, so the wipe is known to be owed

## Closes, moves and photos

- [x] Given a close or a move whose answer was dropped, then it is saved in its person's list with the same key and body
- [x] Given a round, when an answer is dropped, then the round stops, and the close, move or photo waits and is not marked as refused
- [x] Given a photo whose file is being uploaded, when its person leaves, then no finish is sent and the photo waits
- [x] Given a round, when the API answers 401 `not_signed_in` or `token_invalid`, then the round stops, and the close, move or photo waits
- [x] Given a close on its way, when its person's account was deleted and wiped, then the close is not saved again
- [x] Given a close on its way, when someone else signed in and its person came back, then it is saved in the list they see now

## Who should take it

- [x] Given the sheet was closed while sending, when the person logged out before the answer, then no alert shows on the next screen

## Out of scope

- The web (done in B390)
- Stopping the request itself at log out: the API may have the write already
