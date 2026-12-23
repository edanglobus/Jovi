# Acceptance: a tech adds a job for a business (B435)

Each line becomes one test with the same words. Lines marked (parent) keep the words of
`2026-12-22-2200-tech-web-accounts`. "Added" means through `addOwnJob`. Rules: `shape.md`. SQL:
`supabase/tests/add_own_job.sql`, `undo_own_job.sql`, `job_added_notice.sql`; routes: `own-jobs.routes.test.ts`,
`own-jobs.routes.db.test.ts`.

## Adding

- [x] Given a tech of B, when they add a job for B, then it is B's job, accepted, held by that tech, with
      the split the close would use for any of their jobs (parent)
- [x] Given the save works, then the job's timeline has one event, accepted, by that tech
- [x] Given the tech has a job at that time, then the new one saves with no warning
- [x] Given a wrong custom field, a job type of another business or a start more than 5 minutes ago, then 400
      `validation_failed` with createJob's paths, and nothing is saved
- [x] Given a picked suggestion, then the job has its place, with at most one paid lookup; given the lookup fails,
      then the job saves with no place
- [x] Given a tech, when they ask for address suggestions or an address, then it works with the same limits as an
      owner's; a person with neither action gets 403
- [x] Given this tech holds an open job for that phone, then 409 `open_job_exists` names that job; with
      `allowOpenJob` it saves
- [x] Given `leadSource`, `urgent` or `durationMinutes` is sent, then it is not used: not urgent, the type's length

## Sent again

- [x] Given the same id is sent twice, also at the same time, then there is one job, one customer count and one
      notice, and both answers are the same
- [x] Given the job was closed since, when the same id is sent again, then address, notes and custom fields are empty
- [x] Given the job was undone, given back or given to another tech, when the same id is sent again, then 409
      `job_id_taken`, no job is made and nothing says who has it
- [x] Given the id of a job of someone else or of another business, then 409 `job_id_taken`

## The owner's customer

- [x] Given a new phone, then B has a new customer with the typed name, address and email
- [x] Given the phone is B's customer with a name, address and email, then the job joins them, all three stay,
      and the job keeps the typed address
- [x] Given that customer has no name or no email, then the typed one fills it
- [x] Given a tech closes a job they added with a customer email, then it is saved only when the customer has none;
      on a job the owner sent it is saved as today

## Nothing tells the tech the customer was known

Each with a customer B knows (saved name, email, address, past jobs) and a new one, same typed input.

- [x] Given both, then status, fields and values of the add answer are the same but for ids, job number and times, and
      no answer has a customer id or customer
- [x] Given both, when the tech opens the job's work view, then it has the typed name, phone and email; what they did not
      type is null
- [x] Given both, when the tech lists jobs, then the row has the typed name
- [x] Given both, when the tech searches the saved name, then the job is not found; by the typed name it is
- [x] Given both, when the tech reads the job by work view, list, move or close, then `customerId` is the empty UUID, and
      a search with the real `customerId` finds no job they added
- [x] Given no typed email, when the tech sends the job's estimate or invoice, then both answer `no_customer_email`
- [x] Given a typed email, when they send it, then both send; the known one goes to B's saved email
- [x] Given two adds for one phone and the first undone, when the tech sends the second's invoice, then both answer the
      same and send
- [x] Given an open job, when the tech reads its invoice, then `billTo` has the typed name; its PDF link and the
      Storage policy refuse them
- [x] Given the tech gave the job back and accepts it again, then the answer has the typed name
- [x] Given another tech holds an open job for that phone, then the add works and nothing in the answer says so
- [x] Given both were undone, then the answers are the same, and adding the phone again answers the same
- [x] Given a signed-in tech reads `jobs.jobs` straight, then a job they added is not there, one the owner sent is
- [x] Given another tech is given the job, then they read the saved contact, as on any job
- [x] Given the owner, then every read shows the saved customer and the real `customerId`

## The owner's notice

- [x] Given a job was added 20 seconds ago, then each person with `job.view_all` gets one `job_added` notice with the
      tech's name, job type and start; the adder gets none
- [x] Given less than 20 seconds, then there is no notice yet
- [x] Given another tech holds an open job for that phone, then the notice says the customer already has an open
      job; with none it says false
- [x] Given the notice, its push and its queue item, then none has the customer's name, phone, address, email or notes
- [x] Given the queue runs the item twice, then there is one notice per person
- [x] Given an owner turned the `job_added` switch off, then no notice; it is on by default
- [x] Given a person who can't see all jobs any more reads an old notice, then `addedJob` is null

## Undo

- [x] Given Undo within 10 seconds, then the job is gone and B's owner never gets a notice (parent)
- [x] Given an undo 19 seconds after the save, then it works; from 20 seconds on, 409 `undo_too_late` and the notice goes out
- [x] Given an undone job, then its row has no address, notes, custom fields, place or typed name and email
- [x] Given the job made the customer and no other job uses them, then the customer is gone with their details
- [x] Given B had the customer, then name, address, email and job count are as before the add
- [x] Given the owner changed a field the job had filled, or made another job for that customer, then the owner's
      value and the customer stay
- [x] Given two adds for one new phone, when the first is undone, then the customer has what the second typed; when both
      are undone, also at the same moment, then the customer is gone
- [x] Given three adds for one new phone, when they are undone one by one, then each empty field takes the oldest value
      typed on a job that is left
- [x] Given an undo while the owner or another tech saves a job for the same new phone, then the customer stays with
      what they typed
- [x] Given an undo while the tech closes another added job for that phone with an email, then both work and the email
      stays
- [x] Given the owner changed the job's address since, when it is undone, then the typed address leaves the customer
- [x] Given the owner typed the same name on their own job for that customer, then it stays after the undo
- [x] Given someone saved the same email on another job of that customer since, then it stays after the undo
- [x] Given files on the job, when it is undone, then they are deleted too
- [x] Given an estimate or invoice on the job, or a notice that already went out, then 409 `undo_too_late`
- [x] Given the same undo again, then 200 and nothing changes
- [x] Given the tech is on the way, or gave the job back, or the owner gave it to someone else, then 409 `undo_too_late`

## Erase and audit

- [x] Given the owner erases the customer after the close, then the typed name, address and email are gone too
- [x] Given the customer was erased, when the tech saves an email on the job they added, then nothing is kept
- [x] Given an add and an undo, then the audit rows say who did it and show personal fields only as "changed"

## Permissions

- [x] Given a business made before or after this change, then its technician role holds `job.add_own` and not
      `job.create`
- [x] Given a tech, when they try to give the new job to someone else, or edit or cancel it, then 403 (parent)
- [x] Given a tech B turned off with an old token, when they add or undo, then 403 and nothing is saved; a person
      not in B gets 404
- [x] Given a tech of A and B, when they add for B, then nothing of it is in A, for its owner or the tech
- [x] Given another tech of B, when they undo a job they did not add, or a job the owner sent, then 404
- [x] Given the table and the inner functions, then `authenticated` and `jovi_api` can't read or run them

## Out of scope

- The phone form, the business pick, "Pick a business first", the Undo bar and its 10 seconds (B436); web (B437)
- "Added by" on the owner's job page and opening it from the notice (B438)
- "Wrong business?", the move, and a tech removing a job after the undo time (B439)
- The same-phone reminder (B434), "approve jobs my techs add", a notice to the customer
- A different typed name is not shown to the owner; the owner sees the saved customer
