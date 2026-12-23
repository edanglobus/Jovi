# Acceptance: An offer answer tries again after a 403 (B395)

Each line becomes one test with the same words. Phone lines go in `tech-job/offer-press.test.ts`
(real API client and session store, fake `fetch` and refresh), log lines in
`platform/http/http.test.ts`. "Answers" means Accept or Can't, from the push or on the screen.
Sources: B395 (backlog row, review of #658), B361 (its spec), `PS` product-spec, `VA` v0-acceptance.

## A 403 may be an old token

- [x] Given a tech whose token is older than their access, when they answer and get a 403, then the session is refreshed once, the same answer is sent once more with the new token, and only the second result shows (Accept opens the job, Can't goes back) [B395; PS F2 "First to accept wins"]
- [x] Given the second try gets 409 `job_taken`, when the tech pressed Accept, then "Job taken" shows [VA F2]
- [x] Given the second try gets a 403 too, when it lands, then Accept shows "This offer is no longer open", Can't ends with no error, and nothing more is refreshed or sent [B395 "once more"; B361]
- [x] Given any answer but a 403 (ok, 401, 404, 409, 500, no network), when it lands, then nothing is refreshed and nothing is sent again [B361 "no retry goes out by itself"; VA F15]

## The refresh goes wrong

- [x] Given the refresh fails and the person is still signed in, when it ends, then the answer is still sent once more, and what that call says shows (no network: the no-connection words) [B395; VA F15]
- [x] Given the refresh ends more than 30 s after the press or tap, when it ends, then nothing more is sent and the no-connection words show with both buttons [B361 "older than 30 s"; VA F15: never kept]

## Permissions

- [x] Given the session ends or another person signs in during the first try or the refresh, when the refresh ends, then nothing more is sent [VA Security; B361 "never goes out as someone else"]
- [x] Given an answer that is refreshed and sent again, when it works or fails, then no id or token is logged, and a refresh error is logged by its name only [B361]

## The log (API)

- [x] Given an expected error whose cause has a code-shaped `code` (`42501`, `57P01`, `ECONNRESET`), when it is logged, then the line has it as `causeCode` [B395; B361]
- [x] Given a cause whose `code` is anything else (a phone, an email, a name, a sentence, an empty or very long text, a number), when it is logged, then the line has no `causeCode` and the value is nowhere in it [B395; `standards/global/errors.md`]

## Out of scope

- A 404 from an old token: a tech who already works in one business and just joined a second (see `shape.md`)
- Reading the offer, the offers list and every other call: a 403 there stays as it is
- A general retry in the API client, and any change to `features/auth` or `features/notifications`
- `error.code` in the `unexpected error` line (`serializeError`)
- New words, screens, routes or tables
