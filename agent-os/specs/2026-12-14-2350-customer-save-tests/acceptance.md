# Acceptance: Customer save tests (B60)

Sources: `reference/v0-acceptance.md` F1 (past job count), F15 (a retried send is saved exactly
once), the audit log line ("names the changed columns of personal fields (phone, address, name)
but keeps the marker 'changed'"); ADR 0011; B09 reviews (PR #44). Every line is pgTAP in
`supabase/tests/customer_save.sql`.

## Retried create job

- [x] Given a job created for a new phone, when the same job id is sent again, then the business has one customer for the phone with a job count of 1
- [x] Given a job created for a new phone, when the same job id is sent again with another name and address, then the answer is existing and the customer keeps the first name and last address
- [x] Given a job sent three times with the same id, when the audit log is read, then it has one customer insert and no customer update
- [x] Given a retried job, when a new job with a new id is created for the same phone, then the job count is 2

## Audit of a customer change

- [x] Given a saved customer, when a new job saves a new name and address, then the audit row lists `last_address` and `name` among the changed columns with "changed" before and after, never the values
- [x] Given a saved customer, when a new job saves a new name and address, then the audit row keeps the job count before and after (1 and 2)
- [x] Given a saved customer, when a new job saves the phone with no name and the same address, then the audit row lists `job_count` and no `name`, `last_address` or `phone`
- [x] Given customer updates, when every customer audit row is read, then no before or after holds the phone, a name or an address value

## Permissions

- [x] Given another business's owner, when they send the same job id, then the answer is id taken and the first business's customer still has a job count of 1
- [x] Given a tech, when they send a create job, then the database rejects it and no customer is saved or counted

## Out of scope

- Two sends at the same moment (needs two connections; the advisory lock covers it)
- API route tests for retries (jobs module, owned by open PR #143)
- Erasing customer data (B59, B61) and customer history (B25)
