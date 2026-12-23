# Acceptance: the phone's New job shows who is free later (B567)

Each line becomes one test with the same words. (s) shared, (m) plain `.ts` on the phone. Now is as before, and the
web's own tests stay green on the moved rules.

## All free techs, later

- [ ] Given Later today at 2:00 PM and an answer with Mike and Dani free, Bo busy and Kim free but not taking offers, then the button says "Send job to 2 free techs" and there is no line (m)
- [ ] Given "Send job to 2 free techs" is pressed, then the job is made and one `sendOffers` goes with exactly those 2 ids and `only` "free" (m)
- [ ] Given one is free, then the button says "Send job to 1 free tech" (m)
- [ ] Given nobody is free then, then "No tech is free then. The job will wait for you in Needs you." shows, the button is Create job and only `createJob` is sent (m)
- [ ] Given everyone got busy before the send, when the API answers 409 `no_techs`, then the form says the job was created but no tech can take it, with no Try again (m)
- [ ] Given it is being asked, then "Loading your techs…" shows, the button has no count, and the send has `only` "free" and no ids (m)
- [ ] Given it is not known (no job type, failed or offline), then "We check who is free when you send it." shows, the button has no count, and the send has `only` "free" and no ids (m)
- [ ] Given a tech on the board who is not in the answer, or one in the answer who is not on the board, then they are not counted (s)
- [ ] Given a free tech whose `takesOffers` is null, then they are counted; false, then they are not (s)

## One tech, later

- [ ] Given an answer for a Chicago business, then every tech but the caller is listed with "Free", "Free until 5:15 PM" on the Chicago clock, "Busy then" or "Not taking offers", and busy wins (m)
- [ ] Given no answer yet, or a failed one, then the names show with no line and can be picked (m)
- [ ] Given a tech who is not in the answer, then their name shows with no line (m)
- [ ] Given Mike is "Busy then", when he is picked and sent, then `assignJob` goes with `allowOverlap` false and `tech_busy` is answered as today (m)
- [ ] Given a picked tech, when the time is changed, then they stay picked (m)

## What is asked

- [ ] Given a later time and a job type of 45 minutes, then that UTC start and 45 are asked; given Length is 90, then 90 (s)
- [ ] Given Now, no time, no job type, a length under 5 or over 1440 minutes, or a time that has passed or is this moment, then nothing is asked (s)
- [ ] Given a business, a time and a length, then `listTechsFreeAt` is sent once with just those three (m)
- [ ] Given nothing to ask about, then the query sends nothing (m)

## Old answers

- [ ] Given an answer for 2:00 PM, when the form says 4:00 PM or another length, then there is no answer; the same time and length, then it counts (m)
- [ ] Given the answer for 2:00 PM comes after the one for 4:00 PM, then 4:00 PM's answer stays (m)
- [ ] Given three changes within 250 ms, then only the last one is asked (m)
- [ ] Given a time that was asked before, when it is chosen again, then it is asked again and the old answer does not show (m)
- [ ] Given the form stays open for 60 seconds, then it is asked again (m)
- [ ] Given an answer, when the next read fails, then the answer is gone (m)
- [ ] Given a chosen time in 10 minutes, then the wait for it is 10 minutes; given one a year away, then the longest a timer holds; given a passed one or none, then there is none (s)

## Permissions (display only; the API checks every call)

- [ ] Given no `job.assign`, then there is no Who gets it, nothing is asked and only `createJob` is sent (m)
- [ ] Given no board (loading, failed, or no `job.view_all`), then nothing is asked, "It goes to every tech who takes offers." shows, and the send has no ids and no `only`, as before (m)
- [ ] Given Me, Pick a few techs or Decide later, then nothing is asked (m)
- [ ] Given businesses A and B with the same time, then A's answer is never B's (m)
- [ ] Given a 403 or 404, then no answer is shown (m)

## Out of scope

- The Pick techs step, Edit job, the web's look, words and behavior
- Names under All free techs; when a busy tech is done; who is free with no job type picked
