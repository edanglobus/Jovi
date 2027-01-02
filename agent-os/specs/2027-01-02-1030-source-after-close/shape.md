# Shape: the source of a job, while closing it and after (B1050)

Edan, 2027-01-02: "make the option to fill out source also when closing a job. or after the job is closed or done."

## What was missing

New job and Edit job already ask "Where did they find you?". A close asked nothing about it, and a closed job can't be edited.

## Decisions

- One small door, `PUT /v1/jobs/{jobId}/source`, saves the source at once, in any state of the job. It is not in the body of the close: so a close never
  waits for it, fails for it, or sends it twice
- It changes the source and nothing else. No message to anybody. The audit log has who changed it
- Who: the job's own tech, or who sees every job. Both need `job.close`. A tech is asked at the close only, as they have no page of a closed job
- Where: a row in the one question "How did Omar pay $130?" and in the full form, phone and web; and on a closed job's page, for who sees every job
- Optional everywhere. The picked one pressed again clears it, as in New job
- The list of sources is today's fixed one. An own list, and what each one costs, stay in B981 to B983
- A job passed from another business, and a job from a file, have no row: the other business decides the first, the second is as its file says
