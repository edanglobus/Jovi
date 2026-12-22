# Acceptance: a tech opens their own job from Jobs (B368)

Each line becomes one test with the same words.

## Row tap on the phone's Jobs tab

- [x] Given a tech's own accepted, on the way or arrived job in Jobs, when tapped, then the job
      page opens
- [x] Given a done or canceled row, then a tech's tap still opens nothing
- [x] Given a new or offered row, when a tech taps it, then it does not open as a job

## Permissions

- [x] Given a job that is now another tech's, when the tech taps its row, then nothing opens
- [x] Given a tech without `job.update_status`, when they tap their own open job, then nothing opens
- [x] Given a person who is owner in one business and tech in another, when they tap their own open
      job, then Owner job opens in the first and the job page in the second
- [x] Given a member with `job.view_all` but not `team.manage`, when they tap an open job, then only
      their own opens the job page

## Out of scope

- What the job page shows (B369) and the message for a job that is gone (built)
- A business picker on the Jobs tab (B41): it shows one business
