# Acceptance: Web empty home for a new owner (B286)

Source: backlog row B286, product-spec F18 ("empty home offers one action, 'Create your first
job'"; "a new owner sends the first job within 5 minutes"), 6.5 ("one main action always
available"), B275 spec Out of scope (PR #470), design Dashboard / Home / New owner (223:12290:
"One action for a new business with no jobs. Goes to the New job drawer").

## New owner home

- [ ] Given an owner with `job.create` whose board is empty, no tech holds cash and `POST /v1/jobs/search` (only the business id, `limit` 1) answers no jobs, when `/` shows, then "No jobs yet", "Create your first job. Your jobs, money and team show up here once work starts." and one button "Create your first job" show, and "No activity today" does not
- [ ] Given the new owner home, when "Create your first job" is pressed, then the New job drawer opens, the same one the sidebar's "New job" opens
- [ ] Given the board has a job today, when `/` shows, then the jobs search is not asked and the board shows as today
- [ ] Given the board is empty and the jobs search answers one job (another day or closed), when `/` shows, then "No activity today" shows and no "Create your first job" button
- [ ] Given the board is empty and the jobs search is still pending or failed, when `/` shows, then "No activity today" shows, no error and no button
- [ ] Given the new owner home and a job made for tomorrow, when the board is asked again, then the jobs search is asked again and "No activity today" shows
- [ ] Given a tech holds cash and no job exists, when `/` shows, then the board shows as today, not the new owner home

## Text and styles

- [ ] Given the new owner home, then every word comes from `t()` and every color from a `tokens.css` variable, and the card has no icon tile

## Permissions

- [ ] Given an owner whose dashboard business lacks `job.create`, when the board is empty and no job exists, then "No activity today" shows and no "Create your first job" button
- [ ] Given two businesses where the drawer's business (first with `job.create`) is not the dashboard's, when the board is empty and no job exists, then no "Create your first job" button shows
- [ ] Given business A on the dashboard, when the jobs search is asked, then its body has only A's id and `limit` 1
- A tech never reaches `/` on the web (`AuthGate`, no `job.view_all`). `searchJobs` scopes by the
  caller's live actions in the API (existing API tests)

## Out of scope

- The design's header ("Good morning, Avi", search box, top right "New job" button): the web
  dashboard header is "Business overview" today; a header change is its own row
- The phone app's empty home (F18 on mobile)
- Any API, contract or DB change
