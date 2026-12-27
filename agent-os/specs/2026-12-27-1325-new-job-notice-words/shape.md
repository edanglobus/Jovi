# Shape: the notice for a new job says so (B862)

When an owner assigns a job, the tech's push and notifications row say "Job changed or canceled".
Assigning is the main flow of the pilot, and the words tell the tech the opposite of what happened.

One category, `job_changed`, covers five things: you got a job, it was edited, moved, taken back or
canceled. A category of its own for a new job needs a migration, so that is B863, after the release.
Until then the one label has to be true for all of them: **"New, changed or canceled job"**.

| Where                              | What                                   |
| ---------------------------------- | -------------------------------------- |
| `integrations/push/words.ts` (API) | Title of the push                      |
| `en.ts` (phone, web)               | Notifications row, switch on the phone |

No route, no SQL, no change to who is told or when.

## Decision

- Words chosen by Claude (small and easy to change). "Job update" was shorter, but hides that a
  job may be new
