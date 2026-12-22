# Acceptance: Techs log in to the web too

Each line becomes one test with the same words. Rows B417 (screens) to B427.

## Getting in (B418)

- [ ] Given a tech with no business of their own, when they log in on the web, then `/work` opens and
      "Use the Jovi phone app" never shows
- [ ] Given a tech opens an owner path such as `/money`, then `/work` opens and no owner call is made
- [ ] Given an owner who works for no one, then the sidebar has no "My work" group
- [ ] Given a person who owns A and is a tech in B, then the sidebar shows "My business" and "My
      work", and the owner pages show A only
- [ ] Given a tech of two businesses, then the card says "You work with 2 businesses"
- [ ] Given the business turns the tech off, when any page asks the API again with the old token, then
      that business's jobs and pay are refused or left out at once (membership is read live, ADR 0010)
      and other businesses stay
- [ ] Given the next token refresh, then that business is gone from the sidebar card too

## My work (B419)

- [ ] Given open offers from two businesses, then one list shows both with each business's name, and
      no address, phone, customer name or price
- [ ] Given Accept is pressed, then the job moves to the schedule; a 409 `job_taken` says "Job taken"
- [ ] Given no offers and no jobs, then one calm line shows

## My jobs (B420)

- [ ] Given a person who owns A and is a tech in B, then the list holds only jobs they hold
- [ ] Given an accepted job, when On my way is pressed, then `moveJobStatus` is sent with no location
- [ ] Given a closed job, then the drawer shows no customer address or phone

## My pay and My month (B421, B422)

- [ ] Given two businesses, then each has its own balance and no total adds them
- [ ] Given a person who owns A, then A is not in My pay
- [ ] Given a settle-up, then it is read only
- [ ] Given a month, then the numbers are the API's `own` scope for one named business

## Contractor or employee (B423, B424)

- [ ] Given an invite with no choice, then the member is a contractor
- [ ] Given the owner picks Employee, then the team list and the tech's own card say Employee
- [ ] Given the label changes, then percents, balances and permissions stay the same

## Joining and starting a business on the web (B425, B426)

- [ ] Given a new account picks Join a team and pastes a live invite link, then they land on `/work`
- [ ] Given an old or wrong link, then a plain message says to ask the business for a new one
- [ ] Given a tech starts their own business, then they own it and stay a tech in the others

## Permissions

- [ ] Given a tech, when they ask for another tech's job, then they get 404
- [ ] Given a tech, when they change someone's label, then they get 403
- [ ] Given business B, when its owner opens the tech, then nothing says the tech owns A or works
      for another business

## Out of scope

- Passing a job from one business to another with a commission (V2), GPS and offline on the web,
  billing, a tech seeing the price before accepting, the dispatcher and partner roles
