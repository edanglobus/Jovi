# Acceptance: better insights

Each line becomes one test with the same words.

## Owner numbers (B458)

- [ ] Given December 22, when the owner reads December, then the change is against November 1 to 22
- [ ] Given a finished month, then the change is against the whole month before
- [ ] Given any month, then kept + techs' pay + parts = came in, to the cent
- [ ] Given a tech, then their kept and canceled numbers add up to the business's with the other techs'
- [ ] Given a job at 11 PM Friday in the business time zone, then it counts as Friday, 11 PM
- [ ] Given a job canceled as "Made by mistake", then it is not in "What got away"
- [ ] Given a job type with 2 jobs, then it is never named as the best per job
- [ ] Given a person without `analytics.view_all`, then the owner numbers answer `permission_denied`

## Tech numbers (B459)

- [ ] Given a tech, then every number comes only from their own done jobs in that business
- [ ] Given a week, then its days add up to the week and its jobs to each day, to the cent
- [ ] Given a job with no Arrived tap, then it is not in time on jobs or pay per hour
- [ ] Given fewer than half of the month's jobs have an Arrived tap, then the hour numbers are null

## Screens (B460, B461, B462)

- [ ] Given Insights, then the first card is what the person kept or earned, and only it is filled
- [ ] Given a chart, then each value can also be read as text, with a screen reader and without color
- [ ] Given fewer than 10 jobs ever, then the page shows the jobs and no charts
- [ ] Given the owner taps a tech, then that tech's page opens
- [ ] Given "See the jobs" on What got away, then Jobs opens with the same canceled jobs
- [ ] Given a tech taps a day in My month, then My week opens on that week
- [ ] Given a 393 px phone, then nothing scrolls sideways
