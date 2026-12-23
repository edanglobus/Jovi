# Acceptance: The phone reads an offer again after an old token (B513)

Each line becomes one test with the same words, in `tech-job/offer-press.test.ts` (real API client and
session store, fake `fetch` and refresh). "Answers" means Accept or Can't, from the push or on the screen.
Sources: B513 (backlog row, reviews of #773), B395 (its spec), `PS` product-spec, `VA` v0-acceptance.

## Reading the offer

- [x] Given a tech whose token is older than their access, when the offer is read and gets a 403, then the session is refreshed once, the offer is read once more with the new token, and the open offer shows [B513; PS F2]
- [x] Given a tech in business A who just joined business B, with a token that lists only A, when B's offer is read and gets a 404, then the session is refreshed once, the offer is read once more, and the open offer shows [B513; VA Security "A tech in two businesses"]
- [x] Given the second read is refused too (403 or 404), when it lands, then "This offer is no longer open" shows, and nothing more is refreshed or read, also not by the query's own retry [B513; B395 "once more"]
- [x] Given a 404 while the token lists the offer's business, when the offer is read, then nothing is refreshed or read again and "This offer is no longer open" shows [B395 "Out of scope": a canceled offer's normal answer]
- [x] Given any other result (ok, 401, 500, no network), when the offer is read, then nothing is refreshed [B395; VA F15]
- [x] Given the refresh fails and the person is still signed in, when it ends, then the offer is still read once more and what that read says shows [B395]

## Answering the offer

- [x] Given a tech in business A who just joined business B, with a token that lists only A, when they answer B's offer and get a 404, then the session is refreshed once, the same answer is sent once more, and only the second result shows [B513; PS F2 "First to accept wins"]
- [x] Given a 404 while the token lists the offer's business, when they answer, then nothing is refreshed and nothing is sent again [B395]

## Permissions

- [x] Given the session ends or another person signs in during the first read or the refresh, when the refresh ends, then nothing more is read [VA Security; B395]
- [x] Given a read that is refreshed and sent again, when it works or fails, then no id or token is logged, and a refresh error is logged by its name only [B395]

Business A vs B and tech vs owner stay the API's checks, with their own tests: nothing changes there.

## Out of scope

- The offers list, the distance, the job screen and every other call: a refusal there stays as it is
- A general retry in the API client; any change to `features/auth`, `features/notifications` or the API
- New words, screens, routes or tables
