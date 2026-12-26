# Acceptance: Send offers once (B698)

## API `POST /v1/jobs/{jobId}/offers` (`dispatch.routes.db.test.ts`)

- [x] Given a send whose offer is now 12 minutes old, when it is sent again with the same key, then 201 with the job and offers as they are now, no new `sentAt`, no event and no push
- [x] Given an open offer 12 minutes old, when two sends with one key arrive at once, then both answer 201 and the tech gets one push
- [x] Given an open offer 12 minutes old, when it is sent with a new key, or with none, then the tech gets one more push
- [x] Given a send that was refused, when the same key is sent again once it can work, then it is sent
- [x] Given a used key, when it comes with other techs, then 409 `idempotency_key_reused`; a key that is no UUID is 400
- [x] Given a repeat after the job was taken, then 201 with the job as it is now and nothing is written
- [x] Given `job.assign` was taken away, when the send is repeated, then 403; a caller of another business gets 404
- [x] Given a send that skipped a tech who takes no offers, when the caller lost `job.view_all` and repeats it, then that tech is not named

## Contract

- [x] Given an optional key, then the header is in `openapi.yaml` as not required, and the client always sends one

## Apps

- [x] Given a send with no answer, when it is pressed again or Try again is pressed, then the same key goes; after it worked, with other techs, or on a list opened again, a new one (web Resend, web Send to free techs, web New job, phone Who should take it, phone New job)

## Job links, from the review of #960

- [x] Given a new link asked twice with one key, then there is one new row and only the second url works; once it is stopped, the same key is 409 `link_ended`

## Out of scope

- `assignJob`: a second assign is refused, it does not push twice
- A new key after 1 minute is a new wish, also with one tech in both lists
