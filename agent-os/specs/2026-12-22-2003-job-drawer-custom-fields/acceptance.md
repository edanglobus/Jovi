# Acceptance: Custom fields and call link in the job drawer (B370)

Each line becomes one test with the same words. Source: `../2026-12-22-0900-ux-review/acceptance.md`,
section "Web job drawer shows the custom fields too (B370)" (approval: see `tasks.md`).

## Custom fields

- [x] Given a job with custom fields, when the drawer shows, then a Job card between Customer and Timeline shows each label and value, in the API's order
- [x] Given a yes/no field, when the drawer shows, then true reads "Yes" and false reads "No"
- [x] Given a number field, when the drawer shows, then it reads as plain digits: 2008 is "2008"
- [x] Given a job with no custom fields, when the drawer shows, then there is no Job card

## Call link

- [x] Given a customer phone, when the Customer card shows, then the number is a `tel:` link with the E.164 number, and the name is outside the link
- [x] Given a customer with name and phone, when the Customer card shows, then it reads name · phone; with no name, the phone only
- [x] Given an E.164 number, when `callUrl` is asked, then it is `tel:` and the number (shared by web and phone)

## Permissions

- [x] Given no customer.view (customer null, empty list), when the drawer shows, then there is no Job card and no `tel:` link

Who may open the drawer (`job.view_all`, own business only) does not change; its tests stay (B101, B157).

## Out of scope

- The drawer's redesign and order (B374), the phone's job page (B369)
- Custom fields in Edit job, a call link in the customers page or other lists
