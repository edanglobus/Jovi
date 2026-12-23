# Acceptance: send offers to free techs only (B501)

Each line becomes one test with the same words. (d) pgTAP, (a) API, (w) web.

## Only free techs

- [x] Given `only: free` and no list, when the job is sent, then every other tech who takes offers and has no job at that time gets an offer, and the busy ones are in `skipped` as `busy` (d)
- [x] Given `only: free` and a listed tech with a job at that time, then that tech is skipped as `busy` and the others are asked (d)
- [x] Given a tech whose other job ends when this one starts, then they are free (d)
- [x] Given `only: taking_offers` and a listed busy tech, then they get the offer (d)
- [x] Given `only` and no list, then the caller gets no offer and is not in `skipped` (d)

## Skipped, not refused

- [x] Given `only` and a list with a tech who takes no offers, then the others get the offer and that tech is in `skipped` as `unavailable` (d)
- [x] Given `only` and a list with an unknown id, a turned off member and a person of another business, then all three are skipped as `not_a_tech` (d)
- [x] Given `only` and a tech who declined this job, then they are skipped as `answered` and their answer stays (d)
- [x] Given a listed tech whose open offer is less than 1 minute old, then they are in `askedTechIds` and get no second push (d)
- [x] Given a tech listed twice, then they are in `askedTechIds` or `skipped` once (d)
- [x] Given a job with an open offer from an earlier send, when another tech is sent it, then `offers` has both and `askedTechIds` only the new one (d)
- [x] Given `only` skips everyone, then the answer is 409 `no_techs`, no offer or event is saved and a new job stays new (d, a)
- [x] Given a send with `only`, then the API answers 201 with `askedTechIds` and `skipped`, and the asked techs get the push (a)
- [x] Given an unknown `only`, then the answer is 400 `validation_failed` (a)

## Old callers

- [x] Given no `only` and a listed tech who takes no offers, then the whole send is refused with 400 at `techIds.<n>`, as before (d, a)
- [x] Given no `only` and no list, then everyone else who takes offers is asked, busy or not, and `skipped` is empty (d)
- [x] Given the 3-argument `dispatch.send_offers`, then it still answers as before (d)

## New job on the web

- [x] Given Now and 2 free techs on screen, then one `sendOffers` goes with exactly those 2 ids and `only: taking_offers` (w)
- [x] Given a later time and the board read, then one `sendOffers` goes with `only: free` and no ids, and `getFreeTechs` is not asked (w)
- [x] Given no board, then `sendOffers` goes with no ids and no `only` (w)
- [x] Given 409 `no_techs`, then the footer says the job was created but no tech can take it, with Done (w)
- [x] Given a 400 on the offer, then its words show, the board is not read again and nothing is sent twice (w)

## Permissions

- [x] Given a caller without `job.assign`, then the send is refused with `only` too (d, a)
- [x] Given a caller with `job.assign` but not `job.view_all`, when the send has no list, then a tech who takes no offers is not in `skipped`; given they listed that tech, then it is (d)
- [x] Given an owner of business A, when they send a job of business B with `only`, then they get 404 (a)
- [x] Given `jovi_api`, then it may run both functions; given `anon` or `authenticated`, then neither (d)

## Out of scope

- The phone's sheet (B377, PR 805), Pick techs, and the web's Resend and Send to N free techs
- Showing who was skipped on New job; `free` when the web has no board (approved words say everyone)
