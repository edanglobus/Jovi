# Acceptance: a notice of another business opens its job on the web (B708)

Each line becomes one test with the same words, but the last, checked by hand. All trace to v0-acceptance F17 and
"Security and permissions", and to ADR 0010. A is the business Jobs shows, B another one where the person sees every job.

## The row

- [ ] Given a notice of B about a job, then its row is a link to `/jobs?job=<id>&business=<B>`
- [ ] Given a notice of A, then its row is a link to `/jobs?job=<id>`, with no business
- [ ] Given a `job_closed` row of B is pressed, then B's job opens in the panel over A's list, the bell's panel closes and the notice is marked read
- [ ] Given a notice of B whose `jobTitle` is null, then its row is no link

## The panel

- [ ] Given B's job is open from the link, then every read of the panel names B, and the list is still asked for A only
- [ ] Given B's job is open, then the line under its title starts with B's name, and its times are in B's time zone
- [ ] Given the business names can't be read, then B's job still opens, with no name
- [ ] Given B's job is open, when a tech is assigned in it, then the call names B
- [ ] Given an assign in B fails after its panel closed, then the page's banner names the job and says why
- [ ] Given B's job is open, when it is closed, then the address is `/jobs` and A's list has its filters and search as before
- [ ] Given B's job is open, when a row of A is pressed, then A's job shows alone in the panel, with A's reads, and the address is `/jobs`
- [ ] Given a job of A is open, when a row of B is pressed in the bell, then B's job takes its place, with nothing of A's in it
- [ ] Given A has no jobs at all, when the link opens, then B's job opens
- [ ] Given A's list can't be read, when the link opens, then B's job opens
- [ ] Given B's time zone can't be read, then Jobs shows "This job didn't open", and Try again opens it

## The address

- [ ] Given the address of B's job is opened fresh (a new tab, a reload), then B's job opens
- [ ] Given B's row is pressed with ctrl, then this tab stays on its page and its address
- [ ] Given B's job was opened from Today, when Back is pressed, then Today shows and the panel is gone
- [ ] Given a `business` that is no UUID, then the plain list opens
- [ ] Given a `business` that is A's, then the job opens as with no business

## Ways out

- [ ] Given B's job is open, then its Estimate and Invoice links carry `business=<B>`, and those of a job of A carry none
- [ ] Given the Estimate page's address with B, then it reads and saves in B
- [ ] Given the Invoice page's address with B, then it reads and saves in B
- [ ] Given B's job is open, then its Details have no link to the customer, and a job of A has it
- [ ] Given unsaved text on an Estimate page, when B's row is pressed, then the page asks first, and Stay keeps the text

## Permissions

- [ ] Given a person who sees every job in A and only takes jobs in B, then a `job_offer` of B is no link
- [ ] Given a person with `job.assign` and `job.close` in A but not in B, when B's job opens, then it has no Assign, Close job, Estimate or Invoice
- [ ] Given a person who left B, when an old link to its job is opened and the API refuses it, then Jobs shows "This job didn't open" over A's list, and nothing asks A for that job
- [ ] Given B's job is open, when a new read of it is refused, then the customer's name, phone and address leave the page
- [ ] Given an Estimate or Invoice address with a business where the person has no `job.close`, then the page says no access and asks for nothing

## By hand

- [ ] Given the built app, then the first load grows by at most 200 bytes

Out of scope: see `shape.md`.
