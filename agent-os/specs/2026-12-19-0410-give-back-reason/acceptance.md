# Acceptance: Owner sees why a tech gave a job back (B198)

Each line becomes one test with the same words. Tests are written before code.

## Read (API and database)

- [ ] Given a job a tech gave back, when the owner reads the job detail, then `givenBack` has the tech's name, the reason word for word and the hand-back time
- [ ] Given a job given back twice (taken again in between), when the owner reads the job detail, then `givenBack` has the newest reason
- [ ] Given a given-back job that was sent to techs again, when the owner reads the job detail, then `givenBack` is still there
- [ ] Given a given-back job that a tech accepted since, when the owner reads the job detail, then `givenBack` is null
- [ ] Given a given-back job that was canceled since, when the owner reads the job detail, then `givenBack` is null
- [ ] Given a job never given back, when the owner reads the job detail, then `givenBack` is null
- [ ] Given a tech who gave a job back and is no longer a member, when the owner reads the job detail, then `givenBack.techName` is null and the reason still shows
- [ ] Given the contract, when `getJobDetail` is read, then its job has `givenBack` (tech name or null, reason, time, or null) and no new route is listed

## Phone (owner)

- [ ] Given a given-back job, when Owner job shows, then a banner reads "Dani gave this job back" and "10:12 AM · “Customer asked to move it to next week.”"
- [ ] Given a given-back job that is `new`, when Owner job shows, then the Status row reads "Unassigned again"
- [ ] Given a hand-back on another day, when Owner job shows, then the banner's time reads `Mon D time`
- [ ] Given a tech with no name now, when Owner job shows, then the banner reads "A tech gave this job back"
- [ ] Given a job with no `givenBack`, when Owner job shows, then there is no banner and the Status row reads as before
- [ ] Given a 300-character reason, when Owner job shows, then the banner shows it in full (it wraps)

## Permissions

- [ ] Given a tech, when they read a given-back job's detail, then they get 403 `permission_denied` and no reason
- [ ] Given an office user with `job.view_all` but no `customer.view`, when they read the job detail, then `givenBack` shows the reason
- [ ] Given an owner of business B, when they read business A's given-back job, then they get 404
- [ ] Given a direct call to `dispatch.last_hand_back` by `authenticated` or `jovi_api`, when it runs, then the database refuses (42501)

## Out of scope

- Web, the board card, the timeline; Send to techs and Assign one tech buttons; hand-back history
