# Acceptance: Change a tech's percent and the business default (B110)

Each line becomes one test with the same words. Tests are written before code.
Traces: product-spec F4 and 8.6, V0 acceptance F4 (percent order, whole numbers 0-100) and the
8.6 audit line, the B110 backlog row.

## Tech percent

- [ ] Given a tech at 35%, when the owner sets their percent to 40, then the answer shows techPercent 40 and percentInUse 40
- [ ] Given a tech at 40%, when the owner sets their percent to null, then the answer shows techPercent null and percentInUse the business default
- [ ] Given a tech at 40%, when the owner sends 40 again, then they get 200 with the same member and no new audit row
- [ ] Given a tech, when the owner sets their percent to 0 or to 100, then it is saved

## Business default

- [ ] Given a business at 35%, when the owner sets the default to 30, then the answer shows defaultTechPercent 30
- [ ] Given a business at 30%, when the owner sends 30 again, then they get 200 with the same split and no new audit row
- [ ] Given a business default changed to 30, when the owner invites a tech without a percent, then the invite has 30
- [ ] Given a business default changed to 30 and a tech with an own percent of 40, when that tech's job is closed, then 40 is used

## Counts for jobs closed after the change only

- [ ] Given a job closed at 35%, when the owner changes the tech's percent to 40, then the job keeps tech_percent 35, its shares and its ledger line, and the tech's balance is unchanged
- [ ] Given the tech's percent changed to 40, when the tech closes their next job, then the split uses 40
- [ ] Given a tech whose percent is null, when the default changes from 35 to 30 and the tech closes a job, then the split uses 30, and a job they closed before keeps 35
- [ ] Given a job closed at 35% and the tech's percent changed to 40, when the owner corrects that job's amount, then the correction splits with 35
- [ ] Given a percent change, when it is saved, then no ledger line and no job row is written

## Audit

- [ ] Given the owner changed a tech's percent from 35 to 40, when the audit log is read, then it has one update row on identity.memberships by the owner naming tech_percent, with old 35 and new 40 not masked
- [ ] Given the owner changed the default from 35 to 30, when the audit log is read, then it has one update row on identity.businesses by the owner naming default_tech_percent, with old 35 and new 30 not masked

## Errors

- [ ] Given a percent of 37.5, 101, -1 or "40", when sent to either route, then 400 `validation_failed` and nothing changes
- [ ] Given a business default of null or a missing field, when sent, then 400 `validation_failed`
- [ ] Given a userId who is not in the business, a removed membership or a disabled tech, when the owner sets their percent, then 404 `not_found`
- [ ] Given a removed (soft deleted) business, when its owner sets the default, then 404 `not_found`
- [ ] Given a removed business and a token issued before the removal (up to one hour old), when its owner sets the default, then 403 `permission_denied`, same as other routes (derived)
- [ ] Given either database function, when it gets a percent outside 0-100, then it answers `invalid_percent` and nothing changes

## Permissions

- [ ] Given a tech of the business, when they set their own or another tech's percent, then they get 403 `permission_denied` and nothing changes
- [ ] Given a tech of the business, when they set the default, then they get 403 `permission_denied` and nothing changes
- [ ] Given the owner of business A, when they set a percent of a tech in business B or B's default, then they get 404 `not_found` and B is unchanged
- [ ] Given a tech who serves businesses A and B, when the owner of A sets their percent, then only their A membership changes
- [ ] Given a signed-in person with no business, when they call either route, then they get 403 `no_business`
- [ ] Given either database function, when a caller without the key (`team.manage` or `business.manage`) in that business calls it directly, then it refuses and nothing changes
- [ ] Given either function, when grants are read, then only `jovi_api` may run it
- [ ] Given the `authenticated` role, when it tries to update identity.memberships or identity.businesses directly, then it is refused

## Out of scope

- **Moving existing techs to a new default** (needs-edan): today join copies the invite's
  percent onto the membership, so changing the default does not move techs who joined at the old
  default, and open invites keep their percent. Should a default change also move techs who
  never got their own percent, or ask the owner "apply to all techs"? Until Edan decides, the
  default only counts for new invites and techs whose percent is null
- **Job percent** (per-job override): the order exists in `pickSplitPercent`; setting it on a job
  is its own item
- **Reading percents**: the team list with percents is B114; the web form is B103; the phone has
  no approved design for this screen
- Percents by job type, flat amounts or other split rules (product-spec "Split rules are a
  strategy", later)
- Changing the percent of a job already closed: only the owner's amount correction (B17) and the
  tech's fix request (B69) change a closed job
