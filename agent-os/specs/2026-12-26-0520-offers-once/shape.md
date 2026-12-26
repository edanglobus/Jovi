# Shape: Send offers once (B698)

`sendOffers` pushes a listed tech again when their open offer is 1 minute old or more (B309). A
call may wait 35 s for the token and 35 s for the answer, so a press after a time out can come
later than that minute, and the tech gets a second push for one wish (security review of #918).

## Decision: a key, not a longer pause

A longer pause only moves the limit and would swallow a real Resend. The apps send an
`Idempotency-Key`, the same one when the same send is pressed again after no answer.

- The key is **optional** (`idempotent: "optional"`): installed apps send none and work as today.
  Sent but not a UUID: 400. The web and the new phone app always send one
- With a key, the send runs once, also for two calls at the same moment (the second waits at the
  claim). A repeat writes no offer and no event, so no push
- A repeat reads the job and its offers as they are now, with the rights of now (`onceAsCaller`).
  Only tech ids and skip reasons are stored; "takes no offers" of a tech who was not listed is
  left out for a caller without `job.view_all` now
- A refused send keeps no key: the same key may be sent again
- The 1 minute pause of B309 stays, for a new key and for no key

## When the apps make a new key

One key per wish. It stays while the same send (same job, same techs) gets no good answer on the
same screen. Sent well, other techs, or the list or panel opened again: a new key, so a real
Resend later pushes again. In New job the made job's send keeps its key.

## Contract and database

- `POST /v1/jobs/{jobId}/offers` (`sendOffers`): same path and shape, plus the optional header
- `dispatch.send_offers_again(business, job, techs, asked, skipped)`, read only, needs `job.assign`,
  granted to `jovi_api` only. Migration `20261227020000_offers_once.sql`. No table changes;
  `platform.idempotency_keys` holds the keys as for other writes
