# Acceptance: UX review

The small fixes that don't wait for a design choice. Each line becomes one test with the same
words. The ranked proposals in `shape.md` get their lines once Edan approves them.

## Web New job, same as the phone (B366)

- [ ] Given the web New job drawer, then it has Urgent, Apt / gate, Notes for the tech and Where
      did they find you
- [ ] Given they are filled, when the job is sent, then `createJob` gets `urgent`, `notes`,
      `leadSource`, and the apt note after the street, as the phone sends them
- [ ] Given a draft saved before these fields, then it still opens

## Job answers name the custom fields (B367)

- [ ] Given a job with custom fields, when its tech reads `getJobWork` or the owner reads the job
      detail, then the answer lists each filled field's label and value in the job type's order
- [ ] Given the job type was edited later, then the labels are those of the job's own type row
- [ ] Given an offer, then it still has no notes and no custom fields

## A tech opens their own job from Jobs (B368)

- [ ] Given a tech's own accepted, on the way or arrived job in Jobs, when tapped, then the job
      page opens
- [ ] Given a done or canceled row, then a tech's tap still opens nothing

## Tech job page shows what to know (B369)

- [ ] Given a job with notes, custom fields, a quoted price and a time, then the job page shows
      each one; what is missing shows no row
- [ ] Given a job kept offline, then the same rows show from the saved copy

## Web job drawer shows the custom fields too (B370)

- [ ] Given a job with custom fields, then the drawer shows each label and value
- [ ] Given a customer phone, then it is a `tel:` link

## Out of scope

New layouts, the jobs table, any change to who may see what.
