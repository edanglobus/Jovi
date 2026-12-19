# Shape: Picked places hardening (B270, from the #440 review)

## Why

B226 (PR #440, spec `2026-12-19-0310-places-one-lookup`) added `jobs.picked_places` and the
definer functions `jobs.remember_pick`, `jobs.picked_place` and `jobs.job_id_state`. Its review
left three nits that this item closes:

1. **No pgTAP for `jobs.job_id_state`.** Its answers (free, here, taken) and its right check are
   only covered through API tests. The database rule should hold by itself: a tech gets 42501,
   and another business's job id is only ever `taken`, never `here`
2. **No test that a second person never reads another's pick.** The B226 tests cover business B
   and a tech, not a second person with `job.create` in the same business
3. **No foreign key on `jobs.picked_places.user_id`.** Any uuid can sit there today

No API, route, contract or app change. No behavior change: the functions already do the right
thing; this item proves it and adds the key.

## Database

Three migrations, versions after everything on `pre-develop` (ends at `20261219190000`) and in
open PRs (#403 ends at `20261219050200`, #453 has none):

- `20261219200000_picked_places_user_index.sql`: `create index if not exists
  picked_places_user on jobs.picked_places (user_id)`. The foreign key needs an index that
  starts with its column (`schema_rules.sql` check 2); the unique key starts with `business_id`.
  Own file: indexes on existing tables never sit next to other changes (`migrations.md`)
- `20261219200100_picked_places_user_key.sql`:
  - **Orphans: delete them first.** `delete from jobs.picked_places p where not exists (select 1
    from identity.users u where u.id = p.user_id)`. A pick is a 24-hour cache, not business
    data: losing one costs at most one paid Places call. None should exist (a pick needs
    `job.create`, so a membership, so a user), so this is expected to delete nothing. The audit
    trigger logs any it deletes
  - `alter table jobs.picked_places add constraint picked_places_user foreign key (user_id)
    references identity.users (id) on delete cascade not valid`. Named and `not valid`, as
    `migrations.md` asks; new rows are checked from here on, so no orphan can slip in before
    the validate. **On delete cascade**: a short-lived cache of personal values must never block
    erasing a person; their picks go with them
- `20261219200200_validate_picked_places_user_key.sql`: `alter table jobs.picked_places
  validate constraint picked_places_user` (own transaction, so the scan doesn't hold the add's
  lock)

Why `identity.users` and not `(business_id, user_id)` to `identity.memberships`: the only unique
index there is partial (`where deleted_at is null`), and a foreign key needs a full unique key.
The live `job.create` check already ties a pick to an active member.

## Tests (pgTAP)

- `supabase/tests/job_id_state.sql` (new): free, here, taken (other business, soft deleted own
  job), tech and non-member refused with 42501
- `supabase/tests/picked_places.sql`: new lines for the second person (a second owner of Key
  Pro, full rights) and the foreign key
- `schema_rules.sql` needs no change: it finds the new key and its index by itself

## Out of scope (other #440 nits, left for later rows)

- A "no policy on purpose" comment on `jobs.picked_places` and its place in the `rls.md` list
- Moving `failureReason` to its own helper in the API
