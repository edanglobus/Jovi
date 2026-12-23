# Shape: New job says how a send ended after the business changed (B519, B528)

New job works in the first business where the person has `job.create`. When that changes (their access
changed), the form of A goes and an empty one of B opens, so nothing typed for A is sent in B (B469).
A send still on its way then has nobody to tell: a job made with no tech, or not made at all, was lost
silently. No API, table or permission changes.

## The rule

- The send of A runs to its end, in A
- **Made and given out**: nothing is said, as in a normal send. B's form stays as it is
- **Anything else**: a banner on the page, as `LateAssigns` does for the job panel. It stays until
  Close. One per job, newest first. B's form shows nothing of it
- The lists are read again when the job was made, and A's draft goes. Not made: A's draft stays

| How it ended                     | Title                                | Line                                                    |
| -------------------------------- | ------------------------------------ | ------------------------------------------------------- |
| Made, no tech, not sent or given | "Drain cleaning · #1001 · Ace Locks" | the drawer's own line, like "The job was created, but…" |
| Made, the tech is busy           | same                                 | "The job was created, but it overlaps another job."     |
| Refused                          | "Drain cleaning · Ace Locks"         | "We couldn't create the job. {reason}"                  |
| No connection                    | same                                 | "No connection, so the job may not be created."         |

Autopilot default (Edan can change):

- The banner names the job type, number and business, never the customer. The business, because each
  one has its own #1001. Its name is left out when it was not read yet
- No Try again or Assign anyway there: the page no longer works in A
- On a narrow page the open form covers the banner; it is there when the form closes

## Files

| File                            | What                                                          |
| ------------------------------- | ------------------------------------------------------------- |
| `new-job/outcome.ts` (new)      | `outcomeLine` (moved from the footer) and `lateJob`, in words |
| `new-job/dispatch.ts`           | keeps the made job's number                                   |
| `new-job/hooks/use-new-job.ts`  | an answer after the form went goes to `onLate`                |
| `shell/components/AppShell.tsx` | holds the late jobs and shows their banners                   |

The words load with the form's file, not in the first load.

## B528

`customer-panel.dom.test.tsx` looked for "201" in the whole saved draft; its random id can hold it. It
checks the fields without the id.
