# Edit job changes the whole job

Backlog: B628 (from issue #914)

## What

Edan's QA pass of 2026-12-25 (issue #914) asks for more of the same kind: missing edit options. Edit job, on the web
and on the phone, changed only the job type, the time and the length. A wrong address or price meant canceling the
job and typing it again. The API's `editJob` takes the rest since B85.

Edit job now also has **Address** (with suggestions near the business, B626), **Price**, **Notes for the tech**,
**Urgent** and **Where did they find you?**, in the words of New job.

Also: the API did not start with a copy of `.env.example`, as an empty `WEB_STAY_LOGGED_IN` was refused. Empty now
counts as not set (off).

## Rules

- What an edit of these sends is one shared rule (`jobEditExtras`), so both apps say and send the same
- Only what the person changed since the form opened is sent, also when someone else saved in between. An address picked from the suggestions goes with its place,
  from the first tap: the full text follows and never writes over what is typed since
- The address and notes are the customer's: without `customer.view` the API leaves them out, so the fields are too

## Not here

- The customer's name and phone: they are edited on the customer (B620)
