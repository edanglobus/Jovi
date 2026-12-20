# Acceptance: Resend offer push cooldown (B309)

Sources: backlog B309 (PR #524 security review), product-spec "Dev security" (per-user rate
limits), B297 spec (resend to picked techs). Tests: `supabase/tests/resend_push_cooldown.sql`
(database), `dispatch.routes.db.test.ts` (API with the real outbox), `packages/shared`
`dispatch.test.ts` (contract).

## Database `dispatch.send_offers` with a tech list

- [ ] Given Dani holds an open offer sent 30 seconds ago, when the owner sends with `techs` [Dani], then the outcome is `sent` and Dani's offer is open with its old `sent_at` and `sent_by`
- [ ] Given Dani holds an open offer sent 61 seconds ago, when the owner sends with [Dani], then Dani's offer is open with a new `sent_at`
- [ ] Given Dani holds an open offer sent 30 seconds ago and Carlos has none, when the owner sends with [Dani, Carlos], then Dani's `sent_at` does not change and Carlos gets a new open offer
- [ ] Given Dani holds an open offer sent 30 seconds ago and Mike one sent 12 minutes ago, when the owner sends with [Dani, Mike], then only Mike's `sent_at` is new
- [ ] Given Dani's offer is `taken` and was sent 30 seconds ago, when the owner sends with [Dani], then it reopens with a new `sent_at` (as before B309)

## API `POST /v1/jobs/{jobId}/offers`

- [ ] Given Dani holds an open offer sent 30 seconds ago, when the owner posts `techIds` [Dani], then 201 answers Dani's offer `open` with the same `sentAt`, and Dani gets no new push
- [ ] Given Dani holds an open offer sent 12 minutes ago, when the owner posts `techIds` [Dani] twice in a row, then both answer 201 and Dani gets exactly one more push

## Contract

- [ ] Given the contract, when `sendOffers` is read, then its `techIds` description says an open offer sent less than 1 minute ago gets no new push, and no route is added

## Permissions

- [ ] Given Dani holds an open offer sent 2 minutes ago, when a tech without `job.assign` sends with [Dani], then it is refused and Dani's `sent_at` does not change
- [ ] Given a tech of business B, when an owner of A sends A's job with that tech listed, then the outcome is `bad_techs` and no offer of B changes (unchanged, B297 test still passes)

## Out of scope

- (Q) Telling the owner that a tech was skipped because of the 1 minute cooldown (the drawer
  shows the same "sent N min ago"); a new message or code is a product decision
- A cooldown per business setting, or a different length
- Sends with no list (New job's "Send to free techs", the phone app): they never push again
- Rate limits on the route itself (per-user HTTP limits are a separate platform item)
