# Acceptance: Techs log in to the web too

Each line becomes one test with the same words. Rows B422 (screens) to B439.

## Getting in (B423)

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

## My work (B424)

- [ ] Given open offers from two businesses, then one list shows both with each business's name, and
      no address, phone, customer name or price
- [ ] Given Accept is pressed, then the job moves to the schedule; a 409 `job_taken` says "Job taken"
- [ ] Given no offers and no jobs, then one calm line shows

## My jobs (B425)

- [ ] Given a person who owns A and is a tech in B, then the list holds only jobs they hold
- [ ] Given an accepted job, when On my way is pressed, then `moveJobStatus` is sent with no location
- [ ] Given a closed job, then the drawer shows no customer address or phone

## My pay and My month (B426, B427)

- [ ] Given two businesses, then each has its own balance and no total adds them
- [ ] Given a person who owns A, then A is not in My pay
- [ ] Given a settle-up, then it is read only
- [ ] Given a month, then the numbers are the API's `own` scope for one named business

## Contractor or employee (B428, B429)

- [ ] Given an invite with no choice, then the member is a contractor
- [ ] Given the owner picks Employee, then the team list and the tech's own card say Employee
- [ ] Given the label changes, then percents, balances and permissions stay the same

## Joining and starting a business on the web (B430, B431)

- [ ] Given a new account picks Join a team and pastes a live invite link, then they land on `/work`
- [ ] Given an old or wrong link, then a plain message says to ask the business for a new one
- [ ] Given a tech starts their own business, then they own it and stay a tech in the others

## An owner's customers stay the owner's (B433, B434)

- [ ] Given a tech closed a job, when they list, search or export their jobs, or read its estimate or
      invoice, then no customer name, phone, address, email or notes show, from the moment of the close
- [ ] Given a tech closed a job for B and owns A, when they search customers or look up the phone in A,
      then nothing of B shows
- [ ] Given My work, My jobs or a job drawer, then there is no export, copy or save customer action
- [ ] Given a tech saves in A the phone of a customer whose job they closed for B in the last 12
      months, then a reminder names B with "Add it for B", and Save still works
- [ ] Given the phone belongs to a customer of B whose job this person never held, then no reminder shows
- [ ] Given a reminder was shown, then nothing in B says so

## A tech adds a job for an owner (B435 to B438)

- [ ] Given a tech of B, when they add a job for B, then it is B's job, accepted, held by that tech, with
      the split the close would use for any of their jobs
- [ ] Given the save works, then B's owner gets one `job_added` notice and the job says who added it
- [ ] Given the same id is sent twice, then there is one job and one notice
- [ ] Given a tech of B and C (after the pilot also of B with their own business A), then the form asks who the job is for,
      nothing is picked, and it can't be sent before they pick
- [ ] Given a tech of B only, then the form names B and does not ask
- [ ] Given the phone is B's customer, then the job joins that customer, the saved name, address and email
      stay, and the answer is the same as for a new customer
- [ ] Given another tech holds an open job for that phone, then the job saves, the tech is told nothing
      and the owner's notice says the customer already has an open job
- [ ] Given this tech holds an open job for that phone, then they are warned and may continue
- [ ] Given a tech, when they try to give the new job to someone else, or edit or cancel it, then 403
- [ ] Given a tech B turned off, or a person not in B, when they add a job for B, then it is refused and
      nothing is saved
- [ ] Given no business is picked, then there are no job types and the button says "Pick a business first"
- [ ] Given a business is picked, then its name is on the form, the button, the job and the close screen
- [ ] Given Undo within 10 seconds, then the job is gone and B's owner never gets a notice
- [ ] Given "Add it for B" on the reminder, then the form opens for B with what was typed, and nothing is
      saved in A

## Wrong business (B439)

- [ ] Given a tech added a job for B by mistake, when they move it to C, then C has the job, held by the
      tech, with C's own number and job type, and B has neither the job nor its address and notes
- [ ] Given that job made the customer in B, then the customer is gone from B; given B had them before or
      another job uses them, then they stay with B's own saved details
- [ ] Given a move, then B's owner is told a job was removed and nothing names C
- [ ] Given a closed job, a job the owner sent, one another tech holds, or one with an estimate or invoice
      sent, then there is no "Wrong business?" and the API answers 409 or 404
- [ ] Given the move fails halfway, then the job is still in B and only there
- [ ] Given C is a business the tech doesn't work for, or one that turned them off, when they move the job to
      C, then it is refused as an add would be (`job.add_own` in C, membership read live) and stays in B
- [ ] Given the same move is sent twice, then C has one job and B's owner one notice
- [ ] Given a move, then the audit and notice rows left in B hold no address, phone, name or notes and don't
      name C (personal columns are written as "changed", ADR 0011), and C's audit says who added the job
- [ ] Given the "On the way" email was sent, then the tech is told so before the move

## Permissions

- [ ] Given a tech, when they ask for another tech's job, then they get 404
- [ ] Given a tech, when they change someone's label, then they get 403
- [ ] Given business B, when its owner opens the tech, then nothing says the tech owns A or works
      for another business

## Out of scope

- Passing a job from one business to another with a commission (V2), GPS and offline on the web,
  billing, a tech seeing the price before accepting, the dispatcher and partner roles
