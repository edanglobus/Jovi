# Acceptance: Follow percent label (B301)

Each line becomes one test with the same words. Tests are written before code.

## Tech share row

- [ ] Given a job with no percent and a follow percent of 35, when Owner job shows, then the Tech share row reads `35% · default`
- [ ] Given a job at 40%, when Owner job shows, then the Tech share row reads `40% · this job only`
- [ ] Given the owner saves Default in the Tech share sheet with a follow percent of 30, when the save answers, then the new row reads `30% · default`

## Permissions

- No change: the row and sheet stay owner only (`team.manage`), covered by the B187 tests

## Out of scope

- The sheet's "Business default" choice label (design S.5 wording)
- Showing which source (job type, tech, business) the follow percent came from
