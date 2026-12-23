# Acceptance: a tech adds a job for a business (B435)

Each line becomes one test with the same words. Lines marked (parent) keep the words of
`2026-12-22-2200-tech-web-accounts`. "Added" means through `addOwnJob`. Rules: `shape.md`. SQL:
`supabase/tests/add_own_job.sql`, `undo_own_job.sql`, `job_added_notice.sql`; routes: `own-jobs.routes.test.ts`,
`own-jobs.routes.db.test.ts`.

## Adding

- [ ] Given a tech of B, when they add a job for B, then it is B's job, accepted, held by that tech, with
      the split the close would use for any of their jobs (parent)
- [ ] Given the save works, then the job's timeline has one event, accepted, by that tech
- [ ] Given the tech has a job at that time, then the new one saves with no warning
- [ ] Given a wrong custom field, a job type of another business or a start more than 5 minutes ago, then 400
      `validation_failed` with createJob's paths, and nothing is saved
- [ ] Given a picked suggestion, then the job has its place, with at most one paid lookup; given the lookup fails,
      then the job saves with no place
- [ ] Given a tech, when they ask for address suggestions or an address, then it works with the same limits as an
      owner's; a person with neither action gets 403
- [ ] Given this tech holds an open job for that phone, then 409 `open_job_exists` names that job; with
      `allowOpenJob` it saves
- [ ] Given `leadSource`, `urgent` or `durationMinutes` is sent, then it is not used: not urgent, the type's length

## Sent again

- [ ] Given the same id is sent twice, also at the same time, then there is one job, one customer count and one
      notice, and both answers are the same
- [ ] Given the job was closed since, when the same id is sent again, then address, notes and custom fields are empty
- [ ] Given the job was undone, given back or given to another tech, when the same id is sent again, then 409
      `job_id_taken`, no job is made and nothing says who has it
- [ ] Given the id of a job of someone else or of another business, then 409 `job_id_taken`

## The owner's customer

- [ ] Given a new phone, then B has a new customer with the typed name, address and email
- [ ] Given the phone is B's customer with a name, address and email, then the job joins them, all three stay,
      and the job keeps the typed address
- [ ] Given that customer has no name or no email, then the typed one fills it
- [ ] Given a tech closes a job they added with a customer email, then it is saved only when the customer has none;
      on a job the owner sent it is saved as today

## Nothing tells the tech the customer was known

Each with a customer B knows (saved name, email, address, past jobs) and a new one, same typed input.

- [ ] Given both, then status, fields and values of the add answer are the same but for ids, job number and times, and
      no answer has a customer id or customer
- [ ] Given both, when the tech opens the job's work view, then it has the typed name, phone and email; what they did not
      type is null
- [ ] Given both, when the tech lists jobs, then the row has the typed name
- [ ] Given both, when the tech searches the saved name, then the job is not found; by the typed name it is
- [ ] Given both, when the tech reads the job by work view, list, move or close, then `customerId` is the empty UUID, and
      a search with the real `customerId` finds no job they added
- [ ] Given no typed email, when the tech sends the job's estimate or invoice, then both answer `no_customer_email`
- [ ] Given a typed email, when they send it, then both send; the known one goes to B's saved email
- [ ] Given an open job, when the tech reads its invoice, then `billTo` has the typed name; its PDF link and the
      Storage policy refuse them
- [ ] Given the tech gave the job back and accepts it again, then the answer has the typed name
- [ ] Given another tech holds an open job for that phone, then the add works and nothing in the answer says so
- [ ] Given both were undone, then the answers are the same, and adding the phone again answers the same
- [ ] Given another tech is given the job, then they read the saved contact, as on any job
- [ ] Given the owner, then every read shows the saved customer and the real `customerId`

## The owner's notice

- [ ] Given a job was added 20 seconds ago, then each person with `job.view_all` gets one `job_added` notice with the
      tech's name, job type and start; the adder gets none
- [ ] Given less than 20 seconds, then there is no notice yet
- [ ] Given another tech holds an open job for that phone, then the notice says the customer already has an open
      job; with none it says false
- [ ] Given the notice, its push and its queue item, then none has the customer's name, phone, address, email or notes
- [ ] Given the queue runs the item twice, then there is one notice per person
- [ ] Given an owner turned the `job_added` switch off, then no notice; it is on by default
- [ ] Given a person who can't see all jobs any more reads an old notice, then `addedJob` is null

## Undo

- [ ] Given Undo within 10 seconds, then the job is gone and B's owner never gets a notice (parent)
- [ ] Given an undo 19 seconds after the save, then it works; from 20 seconds on, 409 `undo_too_late` and the notice goes out
- [ ] Given an undone job, then its row has no address, notes, custom fields, place or typed name and email
- [ ] Given the job made the customer and no other job uses them, then the customer is gone with their details
- [ ] Given B had the customer, then name, address, email and job count are as before the add
- [ ] Given the owner changed a field the job had filled, or made another job for that customer, then the owner's
      value and the customer stay
- [ ] Given the same undo again, then 200 and nothing changes
- [ ] Given the tech is on the way, or gave the job back, or the owner gave it to someone else, then 409 `undo_too_late`

## Erase and audit

- [ ] Given the owner erases the customer after the close, then the typed name and email are gone too
- [ ] Given an add and an undo, then the audit rows say who did it and show personal fields only as "changed"

## Permissions

- [ ] Given a business made before or after this change, then its technician role holds `job.add_own` and not
      `job.create`
- [ ] Given a tech, when they try to give the new job to someone else, or edit or cancel it, then 403 (parent)
- [ ] Given a tech B turned off with an old token, when they add or undo, then 403 and nothing is saved; a person
      not in B gets 404
- [ ] Given a tech of A and B, when they add for B, then nothing of it is in A, for its owner or the tech
- [ ] Given another tech of B, when they undo a job they did not add, or a job the owner sent, then 404
- [ ] Given the table and the inner functions, then `authenticated` and `jovi_api` can't read or run them

## Out of scope

- The phone form, the business pick, "Pick a business first", the Undo bar and its 10 seconds (B436); web (B437)
- "Added by" on the owner's job page and opening it from the notice (B438)
- "Wrong business?", the move, and a tech removing a job after the undo time (B439)
- The same-phone reminder (B434), "approve jobs my techs add", a notice to the customer
- A different typed name is not shown to the owner; the owner sees the saved customer
