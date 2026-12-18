# Acceptance: Owner cancels a job a tech already took (B108)

Sources: backlog B108 (accepted, on the way, arrived; reason required, tech notified, offer
closed, no ledger line, key `job.cancel`); `reference/product-spec.md` F1 ("cancel needs a
reason and notifies the tech"), F17 ("Tech: change or cancel on my job"; quiet hours only
urgent), 8.6 ("Cancel job": owner yes, tech no; audit log for every cancel);
`reference/v0-acceptance.md` (legal status order; a canceled close "creates no money moves";
every cancel in the audit log); B66 spec `../2026-12-14-1420-owner-cancel-job/`; B72 spec
`../2026-12-15-1600-more-notifications/` (its Out of scope names "cancel on my job" for this
feature). Database lines become pgTAP in `supabase/tests/cancel_taken_job.sql`; API lines vitest
in `apps/api/src/modules/jobs/` and `packages/shared/src/contract/jobs.test.ts`.

## Database

- [ ] Given an accepted, an on the way and an arrived job, when the owner cancels each with a reason, then each is `canceled` with the trimmed reason, `closed_at` and `closed_by`, its `tech_id` stays, and one status event names the move and the owner
- [ ] Given a taken job, when the owner cancels it, then its tech's accepted offer answers `canceled` and the other techs' `taken` and `declined` offers stay as they were
- [ ] Given a taken job canceled by the owner, when its tech accepts the offer again, then the answer is not found
- [ ] Given a taken job, when the owner cancels it, then the job has no amount, no shares and no ledger move, and the tech's balance is the same as before
- [ ] Given a taken job, when the owner cancels it, then its tech gets one `job_changed` notification for the job and no other person gets one
- [ ] Given a `job_changed` that should push, when the cancel saves it, then one `NotificationSaved` outbox row with its id, user, job and category is written in the same transaction
- [ ] Given a tech inside quiet hours and a non-urgent job, when the owner cancels it, then the center row is written and no outbox row; for an urgent job, the outbox row is written
- [ ] Given a tech who turned `job_changed` off in that business, when the owner cancels their job, then the cancel succeeds, no notification is written and the answer says the tech was not notified
- [ ] Given an owner who took the job themselves, when they cancel it, then no notification is written
- [ ] Given a taken job canceled by the owner, when the same cancel is sent again, then the job comes back unchanged, with no second event and no second notification
- [ ] Given a taken job closed as customer canceled, when the owner cancels it, then the job comes back unchanged and no notification is written
- [ ] Given a done job, when the owner cancels it, then the answer is illegal and the job, its money and the ledger are unchanged
- [ ] Given a new or offered job, when the owner cancels it, then it is canceled as in B66 and no job_changed notification is written (B219: open offers hear offer_canceled)
- [ ] Given a taken job cancel, when the audit log is read, then it has the status before and after and the reason as `changed` (ADR 0011)
- [ ] Given `dispatch.cancel_offers`, when its grants are checked, then no role can run it

## API

- [ ] Given an accepted job, when `POST /v1/jobs/{jobId}/cancel` is sent with a reason, then the answer is 200 with the canceled job and `techNotified` true, and the tech got one push with the job id and category `job_changed`
- [ ] Given a new or offered job, when it is canceled, then the answer is 200 with `techNotified` false
- [ ] Given the push adapter fails, when the owner cancels a taken job, then the cancel still answers 200 and the failure is logged
- [ ] Given a cancel answered with the tech notified, when the use case runs, then it asks the outbox to deliver once; not notified, illegal and not found do not
- [ ] Given a blank reason or one over 300 characters on a taken job, when it is sent, then the answer is 400 `validation_failed` and the job is unchanged
- [ ] Given a done job, when it is canceled, then the answer is 409 `illegal_status_change`; given no such job, 404 `not_found`

## Permissions

- [ ] Given the tech who holds the job, when they cancel it, then it is refused (42501 in the database, 403 in the API) and the job is unchanged
- [ ] Given someone with `job.cancel` but not `job.view_all`, when they cancel a taken job, then it is refused
- [ ] Given the owner of business B, when they cancel a taken job of business A, then the answer is not found and A's job and tech get nothing

## Out of scope

- Telling techs with an open offer that the job was canceled (B66 jobs): needs Edan, issue #294
- Push text and the real push adapter (B73)
- Taking a job back from a tech without canceling it (reassign)
- A screen: the owner's cancel button and the tech's canceled view are app items
