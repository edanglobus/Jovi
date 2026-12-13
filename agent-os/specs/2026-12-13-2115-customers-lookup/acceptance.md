# Acceptance: Customers lookup (B09)

Sources: `reference/v0-acceptance.md` F1 ("Typing an existing customer's phone fills name and last
address and shows the past job count"; "Phones are always stored as E.164; '(555) 123-4567' and
'5551234567' are the same customer"), `reference/product-spec.md` F1 (customer keyed by E.164
phone), F8 (customer history), 8.6 (see customer details: owner yes, tech only on own active job;
every table has `business_id` and RLS). Database lines become pgTAP in
`supabase/tests/customers.sql`; API lines become vitest in `apps/api/src/modules/customers/`.

## Database

- [x] Given a new phone, when a job saves its customer, then a customer is saved with the phone, name and address, and a job count of 1
- [x] Given an existing customer, when a job saves the same phone, then no second customer is added, the job count goes up by 1 and the last address is the new one
- [x] Given an existing customer, when a job saves the phone with no or a blank address, then the last address stays
- [x] Given an existing customer with a name, when a job saves the phone with no name, then the name stays
- [x] Given a phone that is not E.164, when a customer is saved, then the database rejects it
- [x] Given the same phone in two businesses, when each saves it, then each business has its own customer
- [x] Given a tech, when they save a customer, then the database rejects it
- [x] Given an owner, when they look up a saved phone, then they get the name, last address and past job count
- [x] Given an owner, when they look up a phone with no customer, then the answer is not found
- [x] Given a tech, when they look up a customer, then the database rejects it
- [x] Given an owner of another business, when they look up this business's customer, then the database rejects it
- [x] Given customers, when a tech of the business reads the table, then they see none; the owner sees their own business's only
- [x] Given the customer functions, when their grants are checked, then the API role runs only the lookup
- [x] Given a saved customer, when the audit log is read, then it keeps no phone, name or address value

## API

- [x] Given an owner, when they look up "(555) 123-4567" and the customer was saved as "+15551234567", then they get 200 with the name, last address and past job count
- [x] Given an owner, when they look up "5551234567", then the same customer comes back
- [x] Given a phone with no customer, when the owner looks it up, then they get 200 with customer null
- [x] Given a phone that is not a phone, when it is looked up, then the answer is 400
- [x] Given a tech, when they look up a customer, then the answer is 403
- [x] Given a business the caller is not in, when they look up a customer in it, then the answer is 404
- [x] Given no token, when a customer is looked up, then the answer is 401

## Out of scope

- The create job API that calls `save_for_job` (B10) and the screen that fills the fields (B12)
- The last job amount on the chip ("3 past jobs, last $180"): it needs closed jobs (B10, B16)
- A list of past addresses, notes and custom fields on the customer; customer history and search
  (B24, B25)
- A tech seeing a customer on their own active job (B13, B25)
