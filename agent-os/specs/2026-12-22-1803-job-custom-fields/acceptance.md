# Acceptance: Job answers name the custom fields (B367)

Each line becomes one test with the same words. Source: `../2026-12-22-0900-ux-review/acceptance.md`,
section "Job answers name the custom fields (B367)", approved by Edan on 2026-12-22.

## The list

- [x] Given a job with custom fields, when its tech reads `getJobWork`, then the answer lists each filled field's label and value in the job type's order
- [x] Given a job with custom fields, when the owner reads the job detail, then the answer lists each filled field's label and value in the job type's order
- [x] Given a field left empty and a yes/no field answered no, when the job is read, then the empty one is not listed and the no is listed as false
- [x] Given a job with no custom fields, when it is read, then the list is empty
- [x] Given the job type was edited later, when the job is read, then the labels are those of the job's own type row

## Who sees it (as the notes today)

- [x] Given an offer, when its tech reads it, then it still has no notes and no custom fields
- [x] Given someone with job.view_all but no customer.view, when they read the job detail, then the list is empty, as the notes are hidden
- [x] Given the customer was erased, when the owner reads the job detail, then the list is empty
- [x] Given a tech's job that is done, when they read `getJobWork`, then it is still not found, so no custom fields after the close
- [x] Given the API role, when it calls `jobs.custom_field_list` directly, then it is refused (granted to no one)

## Out of scope

- The phone and web rows that show the list (B369, B370)
- Any change to `job.customFields` (key to value), which stays as it is
