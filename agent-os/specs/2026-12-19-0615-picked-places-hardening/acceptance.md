# Acceptance: Picked places hardening (B270)

Each line becomes one test with the same words. Tests are written before code.

## Job id state (`supabase/tests/job_id_state.sql`)

- [ ] Given no job has that id, when business A's owner calls `jobs.job_id_state`, then the answer is `free`
- [ ] Given a live job of business A, when business A's owner calls `jobs.job_id_state` with its id, then the answer is `here`
- [ ] Given a soft deleted job of business A, when business A's owner calls `jobs.job_id_state` with its id, then the answer is `taken`
- [ ] Given a live job of business A, when business B's owner calls `jobs.job_id_state` for business B with its id, then the answer is `taken`, never `here`

## Picks stay with their person (`supabase/tests/picked_places.sql`)

- [ ] Given business A's owner remembered a pick, when a second person of business A with `job.create` reads `jobs.picked_place` for that `placeId`, then the answer is none
- [ ] Given two people of business A remember the same `placeId`, when each reads `jobs.picked_place`, then each gets their own place and there are two rows

## Foreign key on `user_id` (`supabase/tests/picked_places.sql`)

- [ ] Given the migrations ran, when the catalog is read, then `jobs.picked_places` has a validated foreign key `picked_places_user` from `user_id` to `identity.users`
- [ ] Given a `user_id` with no `identity.users` row, when a pick is written, then it is refused with 23503 and nothing is saved
- [ ] Given a person with a remembered pick and no other rows, when their `identity.users` row is deleted, then their pick is deleted too

## Permissions

- [ ] Given a tech of business A (no `job.create`), when they call `jobs.job_id_state`, then it is refused with 42501
- [ ] Given business B's owner, when they call `jobs.job_id_state` for business A, then it is refused with 42501

## Out of scope

- API, route, contract or app changes (none needed)
- The other #440 nits: "no policy on purpose" comment and `rls.md` list, `failureReason` helper
