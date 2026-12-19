# Acceptance: Places cost, one paid lookup per picked job (B226)

Sources: ADR 0019 (Places API (New) only, budget); B207 spec `2026-12-15-1740-new-job-picked-place`;
`standards/api/integrations.md`, `standards/global/errors.md`, `standards/global/logging.md`;
PR #321 review. API lines are vitest in `apps/api/src/modules/jobs` (fake maps counts calls);
database lines are pgTAP in `supabase/tests/picked_places.sql`.

## One paid lookup per picked job (API)

- [ ] Given an owner resolved a `placeId` (one maps call), when they create a job with that `placeId`, then the job's place is saved with the resolved city, ZIP, lat and lng and maps is not asked again
- [ ] Given an owner resolved a `placeId`, when they edit a job's address with that `placeId`, then the resolved place replaces the old one and maps is not asked again
- [ ] Given no resolved pick for that `placeId` (resolve failed or never ran), when the owner creates a job with it, then maps is asked once and the place is saved
- [ ] Given a pick resolved more than 24 hours ago, when the owner creates a job with it, then maps is asked once and the new answer is saved
- [ ] Given owner A resolved a `placeId`, when owner B of the same business creates a job with it, then maps is asked once (a pick is the caller's own)
- [ ] Given resolve answers a place but remembering it fails, when the phone resolves, then the address is still answered (200) and the log has the reason only
- [ ] Given a remembered pick, when it is logged, then the log has no place id, address, lat or lng

## No paid lookup that saves nothing (API)

- [ ] Given a job already made, when its create is replayed with a `placeId`, then maps is not asked and the answer is the existing job
- [ ] Given a job id already used for another job, when a create with a `placeId` sends it, then maps is not asked and the answer is `job_id_taken`
- [ ] Given a job id that does not exist in the caller's business, when the owner edits its address with a `placeId`, then the answer is 404 and maps is not asked

## Right check error (API)

- [ ] Given the live right check throws a database error, when the owner creates a job with a `placeId`, then maps is not asked, the job is created (201) with no place and the log has the reason only
- [ ] Given the live right check throws a database error, when the owner edits a job's address with a `placeId`, then maps is not asked, the edit is saved and the place is cleared

## Database

- [ ] Given a remembered pick, when the cleanup runs, then rows older than 24 hours are deleted and newer rows stay
- [ ] Given the same caller resolves the same `placeId` twice, when it is remembered, then there is one row with the newer place and time
- [ ] Given a client role (`authenticated` or `anon`), when it reads `jobs.picked_places`, then it is refused

## Permissions

- [ ] Given a tech (no `job.create`), when `jobs.remember_pick` or `jobs.picked_place` is called, then it is refused and nothing is saved or answered
- [ ] Given business A's owner remembered a pick, when business B's owner reads `jobs.picked_place` for that `placeId`, then the answer is none
- [ ] Given business A's owner, when business B's owner edits A's job with a `placeId`, then the answer is not found, maps is not asked and no place is saved

## Out of scope

- Any phone or contract change
- The address limit counting paid calls only
- Two creates of the same new job id at the same moment (each may pay once)
