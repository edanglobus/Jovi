# Acceptance: business picker on New job (B80)

Source: backlog row B80, ADR 0010, product-spec 8.4, V0 acceptance F1, design N.1 and N.2
(`design/mobile/new-new-job-extras-sign-out-and-notices`).

## API: GET /v1/me/businesses

- [ ] Given a person who owns business A and is a technician in business B, when they call `GET /v1/me/businesses`, then they get A with `owner: true` and B with `owner: false`, each with its name
- [ ] Given businesses named "Rapid Fix Co." and "Bright Home Services", when the list is read, then it is ordered by name, then id
- [ ] Given a person whose membership in B is turned off, left or deleted, when they call it, then B is not listed
- [ ] Given a business that was removed, or a membership whose role was removed, when the member calls it, then that business is not listed
- [ ] Given a signed-in person with no business, when they call it, then they get 200 with an empty list
- [ ] Given no token, when the route is called, then the answer is 401 `not_signed_in`
- [ ] Given the database takes too long, when the route is called, then the answer is 503 `database_busy`

## Phone: who sees the Business row (N.1)

- [ ] Given a token with `job.create` in one business only, when New job opens, then no Business row shows
- [ ] Given a token with `job.create` in A and B, when New job opens, then the Business row shows the chosen business's name and "Business for this job"
- [ ] Given a token with `job.create` in A and `job.accept` only in B, when New job opens, then no Business row shows

## Phone: which business is chosen on open

- [ ] Given last used business B still has `job.create`, when New job opens from Today, then B is chosen
- [ ] Given last used business B no longer has `job.create` (or no last used), when New job opens, then the first business by id with `job.create` is chosen
- [ ] Given New job opens from a calendar slot or customer card in business B, when it shows, then B is chosen whatever was last used, and the row does not open the sheet

## Phone: the sheet (N.2)

- [ ] Given the row is tapped, when the sheet opens, then it shows "Create this job for", one line per business with `job.create` in the route's order, and a check on the chosen one
- [ ] Given a business the caller owns, when its line shows, then the subtitle is "You own it"; given one they don't own, then "You take jobs here"
- [ ] Given a business in the token that the route does not list, when the sheet opens, then it is left out
- [ ] Given the sheet is open, when the person taps business B, then the sheet closes, the row shows B, and B is saved as last used for this person
- [ ] Given a job is sent in business B, when it is created, then B is saved as last used for this person
- [ ] Given last used is saved by person X, when person Y signs in on the same phone, then Y's choice does not use X's last used

## Phone: switching business

- [ ] Given a draft typed in A, when the person picks B, then B's own draft (or a blank form) shows, job types and techs are B's, and A's draft is still there when A is picked again
- [ ] Given B is chosen, when the job is sent, then `createJob` gets `businessId` B

## Phone: names not loaded

- [ ] Given the names read has not answered, when New job shows, then the row shows "Business for this job" with no name
- [ ] Given the names read failed, when the row is tapped, then the names are read again
- [ ] Given the names read has not answered, when the row is tapped, then nothing happens (no hidden sheet opens later by itself)

## Permissions

- [ ] Given a person, when they call `GET /v1/me/businesses`, then they never see a business where they have no live membership (business A vs B)
- The picker is display only: `createJob` still checks `job.create` in the body's business
  (existing API tests: 403 without the action, 404 outside the business)

## Out of scope

- Other N screens: job length, customer email, sign-out with unsent changes, businesses-left-out
  banner, saved sets
- A business picker or filter elsewhere (ADR 0010); business names on Today or Jobs
- Owner web
