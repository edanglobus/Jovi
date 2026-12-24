# Acceptance: a close is for the tech the owner saw (B535)

Each line becomes one test with the same words. Olive is the owner, Dani and Mike are techs without
`job.view_all`. "Dani's id" is sent as `techId`.

## Close

- [x] Given Dani's arrived job, when Olive closes it with Dani's id, then it is done with Dani's percent and the one ledger move is Dani's
- [x] Given the job is Mike's now, when Olive closes it with Dani's id, as done or as customer canceled, then the answer is 409 `job_tech_changed` and nothing is saved: no status, money, parts, event, ledger move, customer email or outbox row
- [x] Given that 409, when the same key comes with Mike's id, then it closes once, with Mike's percent and move
- [x] Given Olive's close with Dani's id waits at the job row behind a change to Mike, then it gets 409 `job_tech_changed` and there is no ledger move
- [x] Given the job is Mike's now, when a close comes without `techId`, then it closes for Mike as before
- [x] Given a close with Dani's id that landed, when the same key and body come again, then the answer is the closed job and there is one move
- [x] Given the job is new, or Mike's and done, when Olive closes it with Dani's id, then the answer is 409 `illegal_status_change`
- [x] Given Dani's id in upper case, when Olive closes Dani's job, then it closes

## Preview

- [x] Given Dani's job, when Olive asks for the preview with Dani's id, then it answers Dani's split
- [x] Given the job is Mike's now, when Olive asks for the preview with Dani's id, then the answer is 409 `job_tech_changed`; without `techId` it is Mike's split
- [x] Given a new job, when Olive asks for the preview with Dani's id, then the answer is 409 `illegal_status_change`

## Permissions

- [x] Given the job is Mike's now, when Dani closes it or asks for its preview with Dani's id, then the answer is 404
- [x] Given a job of business A, when the owner of business B closes it or asks for its preview with its tech's id, then the answer is 404

## Web

- [x] Given the form is open on Dani's job, when the split is asked and the job is closed, then both send Dani's id
- [x] Given the web still shows Dani, when the close or the split answers 409 `job_tech_changed`, then the job is read again, the form says the job changed and "Mike has this job now.", what was typed stays and the button is off
- [x] Given a try with no answer, when the job then reads as Mike's and still open, then the form says the job changed and "Mike has this job now.", not that the last try may have closed it
- [x] Given the new tech has no name, then it says "Another tech has this job now."; given the job is new or done by then, then it names nobody
- [x] Given that refusal, when the form is opened again and sent, then it sends Mike's id with a new key
- [x] Given a close form with no `techId`, as on the phone, then its close and preview bodies have no `techId`

## Out of scope

- The phone sending `techId` (an owner's own job, see `shape.md`), and the owner close on the phone (B522)
- A percent that changed between the preview and the close
- Telling the new or the old tech
