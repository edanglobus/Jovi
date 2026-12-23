# Shape: a close is for the tech the owner saw (B535)

An owner opens the close form on Dani's job. Someone gives the job to Mike before the web reads it
again. Today the close goes through with Mike's percent and a ledger move on Mike, from Dani's money and
parts. Now the caller names the tech they saw and the API refuses another one.
Source: review of #823 ("Still open" in `../2026-12-23-0951-owner-close-early/shape.md`), F3, F4.

## Contract

No new route. Both routes take one more optional body field and have one more error.

| Route             | Method and path                    | Access      | New in the body | New error              |
| ----------------- | ---------------------------------- | ----------- | --------------- | ---------------------- |
| `closeJob`        | `POST /v1/jobs/{id}/close`         | `job.close` | `techId?: uuid` | 409 `job_tech_changed` |
| `previewJobClose` | `POST /v1/jobs/{id}/close-preview` | `job.close` | `techId?: uuid` | 409 `job_tech_changed` |

- Left out: as today, unchecked. Older apps and closes saved offline have no `techId`, and their
  request hash stays the same, so a retry over the deploy is still a repeat
- On `closeJob` it is on both results, done and customer canceled: a field that is taken but not
  checked would be a trap
- Order: 404, then `illegal_status_change`, then `job_tech_changed`. A job taken back (`new`) or
  already closed answers as today; the new code always means another tech can be closed for
- The answer never says who the new tech is: the app reads the job again

## API: checked under the lock, no migration

- `jobs.close_view` locks the job row (`jobs.close_check`, newest body 20261224060000) and answers its
  `tech_id`. `job-close.repo.ts` compares it with `techId` before `decide`, and throws `Refused`: the
  transaction rolls back with the key claim, so nothing is saved and the key is not spent
- **Money**: `jobs.close_job` runs in the same transaction with the row still locked, and writes the
  shares and the ledger move for the row's own tech. So the checked tech, the percents and the move are one tech
- The preview takes no lock and writes nothing: `preview-close.ts` compares the `techId` that
  `ledger.close_preview_view` answers
- A repeat (same key and body after a close that landed) answers the closed job, as today

## Web

- `DoneClose` in `@jovi/shared` `close-job` gets an optional `techId`; `donePreviewBody` and
  `doneCloseBody` pass it on, and leave it out when there is none. The web's form fills it with the tech it opened with (`formTech`)
- `closeOutcome` and `previewAnswered` read `job_tech_changed` as `changed`. That already turns the
  button off, reads the job again and keeps what was typed
- New words: when the job reads as another tech's and can still be closed, "Mike has this job now." is
  under "This job changed. Nothing was saved from here.", also after a lost try: a job that can still
  be closed was not closed. No name known: "Another tech has this job now."
- Opened again for Mike, the body has Mike's id, so it gets a new Idempotency-Key

## Who sends it

- **Web owner close**: yes, close and preview
- **Phone, a tech without `job.view_all`**: not needed. Once the job is another tech's, the close is a 404
- **Phone, an owner who works as a tech**: **not covered here**. With `job.view_all` the close passes
  after the job went to someone else, most likely one saved offline. Needs its own row: the phone sends
  the caller's own id as `techId`, and the list of unsent closes says why it was refused
- **Phone, owner close of a tech's job**: B522, no screen yet

## Our defaults

- The compare is in the API, not SQL: the lock is held for the whole transaction and only `jovi_api`
  may run these functions. No signature changes, so no deploy order to think about
- `techId` is made lower case in the contract, so an upper case UUID is not "another tech"
- A close that fails after its panel closed says "This job changed", with no name: the job is not read there
