# Acceptance: who is free at a later time, before the job exists (B499)

Each line becomes one test with the same words. (d) pgTAP, (a) API, (s) shared, (w) web. Now is as before.

## The read

- [x] Given Mike with a taken job from 2:00 to 3:00 PM, when a 2:30 PM time of 60 minutes is asked, then Mike is not free and Dani is (d)
- [x] Given that job, when 3:00 PM is asked, or 1:00 PM for 60 minutes, then Mike is free; 1:00 PM for 90 minutes, then he is not (d)
- [x] Given a tech's jobs that are offered, done, canceled or deleted at that time, then the tech is free (d)
- [x] Given a job from 11:30 PM to 12:30 AM, when midnight is asked, then its tech is not free (d)
- [x] Given a free tech with a job at 5:15 PM that business day, then `freeUntil` is 5:15 PM in UTC; with the next one only the day after in the business's time zone, or while busy, then it is null (d)
- [x] Given a saved job at the same time and length, then each tech is free or busy as `getFreeTechs` says, with the same `freeUntil` for the free ones (d)
- [x] Given a tech who turned offers off, then `takesOffers` is false; with no choice made, true (d)
- [x] Given the caller can take jobs too, then they are not in the answer (d)
- [x] Given a turned off member or one without `job.accept`, then they are not in the answer (d)
- [x] Given an owner, a time and a length, then the API answers 200 with only `techId`, `isFree`, `freeUntil` and `takesOffers` (a)
- [x] Given `minutes` 4, 1441, 60.5 or left out, or a `start` that is not a UTC time or is in year 0000, then 400 `validation_failed` (a)

## Permissions

- [x] Given a tech without `job.assign`, then 403 `permission_denied`; not signed in, then 401 (a)
- [x] Given an owner of business A, when they ask for business B, then 404 `not_found` (a)
- [x] Given an owner of business A, when they ask for business B, then the database refuses (d)
- [x] Given `job.assign` was taken away after the token was issued, then the database refuses (d)
- [x] Given `job.assign` without `job.view_all`, then `takesOffers` is null for everyone (d)
- [x] Given techs of business B with jobs at that time, when A asks, then none of them is in the answer (d)
- [x] Given a person in A and B with a job in B at that time, when A asks, then they are free in A, as `assignJob` in A says (d)
- [x] Given `jovi_api`, then it may run `dispatch.techs_free_at` and not `jobs.tech_next_start`; `anon` and `authenticated` may run neither (d)

## All free techs, later (web)

- [x] Given Later today at 2:00 PM and a job type, then the free techs who take offers are listed with "Free" or "Free until 5:15 PM", without the caller, a busy tech or one not taking offers, and the button says "Send to 2 free techs" (w)
- [x] Given Pick a day and a business in Chicago with the browser in New York, then `start` is that Chicago time in UTC, `minutes` is the shown length, and "Free until" is on the Chicago clock (w)
- [x] Given "Send to 2 free techs" is pressed, then the job is made and one `sendOffers` goes with exactly those 2 ids and `only: free` (w)
- [x] Given nobody is free then, then "No tech is free then. The job will wait for you in Needs you." shows, the button is "Create job" and only `createJob` is sent (w)
- [x] Given everyone on the list got busy before the send, when the API answers 409 `no_techs`, then the footer says the job was created but no tech can take it (w)
- [x] Given no job type or no time is picked yet, or the time has passed, then nothing is asked and "We check who is free when you send it" shows (w)
- [x] Given the read fails, then that line shows, the button has no count and the send goes with `only: free` and no ids (w)
- [x] Given the read is on its way, then "Loading your techs…" shows; pressing the button then sends `only: free` with no ids (w)
- [x] Given ids and a later time, then `offerTo` gives those ids with `only: free`; ids and Now stay `taking_offers` (s)

## The time changes

- [x] Given a list for 2:00 PM, when the time is changed to 4:00 PM, then the list and the count are gone at once (w)
- [x] Given three changes of the time within 250 ms, then only the last one is asked (w)
- [x] Given the answer for 2:00 PM comes after the one for 4:00 PM, then 4:00 PM's list stays (w)
- [x] Given the job type or Length is changed, then it is asked again with the new minutes (w)
- [x] Given When goes back to Now, then the board's free techs show and the send is as before (w)
- [x] Given a list and nothing is touched, when the chosen time passes, then the list and the count are gone (w)
- [x] Given the form stays open and visible for 60 seconds, then it is asked again; hidden, then it is not (w)

## One tech, later (web)

- [x] Given a later time, then every tech but the caller is listed with "Free", "Free until 5:15 PM", "Busy then" or "Not taking offers" (w)
- [x] Given a tech who is "Busy then", when they are picked and sent, then `assignJob` goes with `allowOverlap` false and `tech_busy` shows its dialog (w)
- [x] Given a picked tech, when the time is changed, then they stay picked (w)
- [x] Given the read fails, then the names show with no line and can be picked (w)
- [x] Given New job opened from Mike's calendar slot, when a job type is picked, then his line says whether he is free then (w)

## Not asked (web)

- [x] Given Me, Decide later or Now, then `listTechsFreeAt` is not sent (w)
- [x] Given no `job.assign` or no `job.view_all`, then it is not sent and the form is as before (w)
- [x] Given the board failed, then "It goes to every tech who takes offers." shows and the send has no ids and no `only`, as before (w)

## Out of scope

- The phone's New job (follow-up row, on the same route)
- "1 job today" by each tech, when a busy tech is done, distance, time off
- Who is free with no job type picked
