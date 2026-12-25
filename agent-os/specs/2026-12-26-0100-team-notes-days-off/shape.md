# Team: a tech's page with share, private notes and days off

Backlog: B624 (from issue #914)

## What

Edan's QA pass of 2026-12-25 (issue #914), point 5: edit a tech in Team: their percentage, notes, and upcoming
vacation days they asked for in advance. Web and phone.

- **Share**: the web panel has it. The phone gets the same choice: the business default or their own percent
- **Private notes**: one text per tech, at most 2,000 characters. Only who manages the team reads it, never a tech
  (a manager can read what is written about themselves).
  It is in its own table, as a member can read their own membership row
- **Days off**: a list of first and last days per tech. Two of one tech never overlap. Owners add and remove them
- **Where days off show**: the Team list and the tech's page, the calendar (that tech's column or row), Today, and
  every list to pick a tech from, for the day of the job. An owner can still give a job to a tech who is off, as they
  may have agreed on it

## The server decides who is free

A tech who is off on the job's day is not free: job offers skip them, and every list of techs (free techs of a job,
free at a time, Today) answers `offUntil`, their last day off. The free techs of a job have them last. In the views
of now (Today, New job, the calendar's day) a tech on a job says so, before the day off. A job still open after its
time counts as now. `offUntil` also goes to who can assign jobs. So the apps only show it, and no old app can offer
a job to someone on vacation. `listTimeOff` answers the days off from a day on, only for the Team page and the
calendar. When it can't be read, everything else works and no day off shows there.

## Not here

- A tech asking for days off in the app, and the owner saying yes or no: a flow of its own, recommended to Edan
- Half days

## Room in the phone app

This change passed the phone bundle's fixed limit by 20 KB. The limit stays: the API's docs (route summaries, `when`
lines, `.describe()` texts and the openapi.yaml writer) are left out of the phone app, 85 KB. Nothing there reads them
(`apps/mobile/without-api-docs.js`).
