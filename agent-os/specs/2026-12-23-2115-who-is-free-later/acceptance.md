# Acceptance: who is free at a later time, before the job exists (B499)

Each line becomes one test with the same words. (d) pgTAP, (a) API, (s) shared, (w) web. Now is as before.

## The read

- [ ] Given Mike with a taken job from 2:00 to 3:00 PM, when a 2:30 PM time of 60 minutes is asked, then Mike is not free and Dani is (d)
- [ ] Given that job, when 3:00 PM is asked, or 1:00 PM for 60 minutes, then Mike is free; 1:00 PM for 90 minutes, then he is not (d)
- [ ] Given a tech's jobs that are offered, done, canceled or deleted at that time, then the tech is free (d)
- [ ] Given a job from 11:30 PM to 12:30 AM, when midnight is asked, then its tech is not free (d)
- [ ] Given a free tech with a job at 5:15 PM that business day, then `freeUntil` is 5:15 PM in UTC; with the next one only the day after in the business's time zone, or while busy, then it is null (d)
- [ ] Given a saved job at the same time and length, then each tech is free or busy as `getFreeTechs` says, with the same `freeUntil` for the free ones (d)
- [ ] Given a tech who turned offers off, then `takesOffers` is false; with no choice made, true (d)
- [ ] Given the caller can take jobs too, then they are not in the answer (d)
- [ ] Given a turned off member or one without `job.accept`, then they are not in the answer (d)
- [ ] Given an owner, a time and a length, then the API answers 200 with only `techId`, `isFree`, `freeUntil` and `takesOffers` (a)
- [ ] Given `minutes` 4, 1441, 60.5 or left out, or a `start` that is not a UTC time, then 400 `validation_failed` (a)

## Permissions

- [ ] Given a tech without `job.assign`, then 403 `permission_denied`; not signed in, then 401 (a)
- [ ] Given an owner of business A, when they ask for business B, then 404 `not_found` (a)
- [ ] Given `job.assign` was taken away after the token was issued, then the database refuses (d)
- [ ] Given `job.assign` without `job.view_all`, then `takesOffers` is null for everyone (d)
- [ ] Given techs of business B with jobs at that time, when A asks, then none of them is in the answer (d)
- [ ] Given a person in A and B with a job in B at that time, when A asks, then they are free in A, as `assignJob` in A says (d)
- [ ] Given `jovi_api`, then it may run `dispatch.techs_free_at` and not `jobs.tech_next_start`; `anon` and `authenticated` may run neither (d)

## All free techs, later (web)

- [ ] Given Later today at 2:00 PM and a job type, then the free techs who take offers are listed with "Free" or "Free until 5:15 PM", without the caller, a busy tech or one not taking offers, and the button says "Send to 2 free techs" (w)
- [ ] Given Pick a day and a business in Chicago with the browser in New York, then `start` is that Chicago time in UTC, `minutes` is the shown length, and "Free until" is on the Chicago clock (w)
- [ ] Given "Send to 2 free techs" is pressed, then the job is made and one `sendOffers` goes with exactly those 2 ids and `only: free` (w)
- [ ] Given nobody is free then, then "No tech is free then. The job will wait for you in Needs you." shows, the button is "Create job" and only `createJob` is sent (w)
- [ ] Given everyone on the list got busy before the send, when the API answers 409 `no_techs`, then the footer says the job was created but no tech can take it (w)
- [ ] Given no job type or no time is picked yet, or the time has passed, then nothing is asked and "We check who is free when you send it" shows (w)
- [ ] Given the read fails, then that line shows, the button has no count and the send goes with `only: free` and no ids (w)
- [ ] Given the read is on its way, then "Loading your techs…" shows; pressing the button then sends `only: free` with no ids (w)
- [ ] Given ids and a later time, then `offerTo` gives those ids with `only: free`; ids and Now stay `taking_offers` (s)

## The time changes

- [ ] Given a list for 2:00 PM, when the time is changed to 4:00 PM, then the list and the count are gone at once (w)
- [ ] Given three changes of the time within 250 ms, then only the last one is asked (w)
- [ ] Given the answer for 2:00 PM comes after the one for 4:00 PM, then 4:00 PM's list stays (w)
- [ ] Given the job type or Length is changed, then it is asked again with the new minutes (w)
- [ ] Given When goes back to Now, then the board's free techs show and the send is as before (w)
- [ ] Given the form stays open and visible for 60 seconds, then it is asked again; hidden, then it is not (w)

## One tech, later (web)

- [ ] Given a later time, then every tech but the caller is listed with "Free", "Free until 5:15 PM", "Busy then" or "Not taking offers" (w)
- [ ] Given a tech who is "Busy then", when they are picked and sent, then `assignJob` goes with `allowOverlap` false and `tech_busy` shows its dialog (w)
- [ ] Given a picked tech, when the time is changed, then they stay picked (w)
- [ ] Given the read fails, then the names show with no line and can be picked (w)
- [ ] Given New job opened from Mike's calendar slot, when a job type is picked, then his line says whether he is free then (w)

## Not asked (web)

- [ ] Given Me, Decide later or Now, then `listTechsFreeAt` is not sent (w)
- [ ] Given no `job.assign` or no `job.view_all`, then it is not sent and the form is as before (w)
- [ ] Given the board failed, then "It goes to every tech who takes offers." shows and the send has no ids and no `only`, as before (w)

## Out of scope

- The phone's New job (follow-up row, on the same route)
- "1 job today" by each tech, when a busy tech is done, distance, time off
- Who is free with no job type picked
