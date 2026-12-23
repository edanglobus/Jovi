# Acceptance: tech job page with one next step (B378)

Each line becomes one test with the same words. Source: "Tech job page has one next step (B378)" in
`../2026-12-22-0900-ux-review/acceptance.md`.

## Steps and the one main button

- [x] Given a job that is accepted, on the way or arrived, then the steps read "Accepted", "On the way", "Arrived", "Done" from the shared status words, and the current one is the job's status
- [x] Given accepted, on the way and arrived, then the one main button reads "On my way", "I've arrived" and "Close the job"
- [x] Given a move saved offline, then the steps and the main button follow the saved status
- [x] Given a close saved on this phone, then there is no main button and the page says the close is saved
- [x] Given the steps, then a screen reader hears one line: "Step 2 of 4, On the way"

## What to know

- [x] Given a customer, a time today and 60 minutes, then the line under the job type reads "Sarah Miller · Today 10:30 AM, about 1 hour"; on another day it has the date
- [x] Given no time, then the line is only the customer; given no name, then the phone number stands in its place
- [x] Given notes, custom fields and a price, then there is one row each, in that order, with an icon, its label and its value
- [x] Given a field with no value, then its row is hidden; given no rows, then there is no card
- [x] Given a job, then Where shows its address
- [x] Given a job kept offline, then the same line, rows and address show from the saved copy

## Links

- [x] Given Directions, Call and Text, then each opens the phone's own maps, dialer or Messages for this job
- [x] Given the phone has no app for the link, then the page says so
- [x] Given Back, then the screen before shows; with none behind, Today

## Permissions

- [x] Given no `job.close`, then an arrived job has no main button and no Customer canceled
- [x] Given arrived, or a move that waits, then there is no Give job back
- [x] Given a job that is no longer the tech's (404), then no customer, address, row or button shows, even with held data

Another tech's job and another business's job stay a 404 from `getJobWork`, tested in the API.

## Components (`@jovi/ui`)

- [x] Given `DetailPage` with a footer, then the footer stays in place while the content scrolls; without one, no bar shows
- [x] Given `HeadCard` actions, then each is a button with its label, at least 44 high
- [x] Given `InfoRow`, then its label and value are read together and it is no button

## Seen by eye

- [x] At 320 wide and with doubled text, nothing is cut and the main button is in sight
- [x] The three statuses beside `phone-tech-job.png`, in the PR

## Old lines this replaces

Only these change: in `job-details.test.ts` the "Time" row (its day and zone checks move to the head line); in
`packages/ui/src/icons/names.test.ts` the list `NAMES`, which gets the new icon `directions` (and the picture of
all icons, `components-icon--names.png`).

## Out of scope

- Close the job on one page (B353), tech Today (B352), the offer card and the location views (B354)
- A "…" menu, the note's writer, a gate or parking field, sending SMS from Jovi (B30)
