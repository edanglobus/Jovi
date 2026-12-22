# Shape: web assign follow-ups (B443)

Three small faults in Choose a tech on the web Jobs page, left over from B345 (PR 686,
`../2026-12-22-2006-web-jobs-v4/`). Sources: product-spec F2 (direct assign), v0-acceptance F2 and
F11 (overlap check), B283 ("Removed person"). No new route, contract, table or permission.

| Today                                                                                                     | After                                                               |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| An assign fails after its job's list closed: `use-choose-tech.ts` returns early, no word, no read          | A banner on the page names the job and why; the jobs are read again |
| `sending` looks only at the last call: with A and B waiting, A's button is on and a press does nothing     | Each waiting job's button is off until its own answer               |
| The API answers `""` for an erased tech (`jobs.free_techs`): an empty row and "Assign to "                 | "Removed person", from `personName`                                 |

## How

- **Late** means: the answer comes when that job's Choose a tech list is not open (Back, drawer
  closed, or another job). With its list open, all stays as it is: banner or Tech busy in the list
- **Banner**: error `Banner` of `features/ui`, sticky at the top of the page's content. Title "Couldn't assign
  Car key · #1042" (`jobTitle`, kept with the call, as the job may have left the table). Body:
  `assignErrorReason`; for `tech_busy` "The tech has another job then." Button: Close
- **Sending** is kept per job, not read from the mutation's last call
- **Names** are set once, in `readFreeTechs` of `features/jobs/api.ts`: the rows, the main button,
  Tech busy and the Resend to list all get them

## Decisions (autopilot, small and reversible)

- The banner has no Try again: the job may have changed. The owner presses Assign tech again
- One banner per job, newest first. It goes with Close, when that job's list is opened again, or
  when the business changes. It never opens the list or the Tech busy check by itself
- No tech or customer name in it: tech names leave memory when the list closes (B255)
- A late answer of business A shows nothing under business B
- An erased tech stays pickable as before: the API decides who can take a job
- A late success says nothing, as today: the jobs are read again and the row shows the tech

## Touches

`apps/web/src/features/jobs`, `apps/web/src/i18n/en.ts` (2 or 3 texts), `apps/web/AGENTS.md`. No tables.
