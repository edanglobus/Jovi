# Shape: what a refusal still leaves on the web (B700)

B566 (`2026-12-24-1100-web-no-business`) made a refused read lose its data on every page and left four gaps for a
follow-up (its `shape.md`, "Left for a follow-up"; PR 905). This closes them. "Refused" is `isGoneCode`: `not_found`,
`permission_denied`, `no_business`. No API, contract, table, permission or new word.

## New job

The phone lookup's name and address are copied into the draft and the tab's `sessionStorage`, so the client's rule
can't reach them.

- The draft gets `filled`: which of `phone`, `customerName` and `address` hold what the API gave. Names of fields only, never a copy
  of the text. It is in the saved draft, so it works after a reload. A draft saved before this reads as none
- Filled by: the lookup, a New job opened for a customer (B469), and an address picked from the customer's own list
- A change by the person takes the field out of `filled`: what they typed is theirs and stays
- When the lookup is refused, every filled field is emptied before the next draw, on the form and in the saved draft
- Only the lookup's refusal says the customer may not be seen. So another refused read of the open form (job types,
  techs, share) and a send that failed ask the lookup again
- A person who loses `customer.view` with the form open, or opens a kept draft without it, loses the filled fields too:
  the lookup is then off and never answers

## Close the job

`JobDrawer.tsx` shows an error in place of a refused job, and no panel when the list is refused, so "Job closed" had
nowhere to show. It goes on the page, where late failures go (`LateAssigns`), green, with Close. It
names no job, as Mark paid's line after a refusal. When the job can be read, its panel says it as today.

How the panel went is told by the page's reads: a refused one on screen as the job leaves. A close that works after the
person closed the panel says nothing, as today.

One line per job: another job's close never takes the first line away. Calendar and Today show the line over their
error too; the lines of calls that failed name a job, so they stay off a refused page.

## Team's erase

An erase on its way while Team is refused lost its confirm, so its failure showed nowhere. The page now says it over
the error, with no name: "The data wasn't erased. Try again.", or the connection's line. The same for the erase in a tech's
panel. The line goes when the same person's erase is tried again and works. An erase that is refused itself with its confirm open hides the team, as today.

## Settings, Job types

- The list is refused: the panel closes and forgets its name, prices and share, and stays closed when the list is back
- Only the shares are refused: the panel stays and forgets the share, as if it was not read yet

## Autopilot defaults

- An address typed by hand that is the same as one the customer has counts as theirs, so it goes too
- The lookup coming back fills the empty fields again
- The page's line about a close stays until it is closed, the job shows again, or another business is picked

## Left out

- The saved draft while New job is closed: it is asked, and emptied, when New job opens
- A phone changed to an unfinished number: nothing can be asked, so the filled name stays until a full one is typed
- A name or address the person changed by hand after it was filled

## Touches

In `apps/web/src/features/`: `new-job/` `form.ts`, `index.ts`, `hooks/use-new-job.ts`, `hooks/use-customer.ts`, `hooks/use-who.ts`;
`jobs/` `hooks/use-close-job.ts`, `hooks/use-hidden-close.ts` (new), `hooks/use-late-failures.ts`, `components/LateAssigns.tsx`;
`calendar/` `hooks/use-calendar-job.ts`, `pages/calendar-page.tsx`; `dashboard/` `hooks/use-today-job.ts`, `pages/dashboard-page.tsx`;
`team/` `member.ts`, `hooks/use-team.ts`, `hooks/use-member.ts`, `hooks/use-past-members.ts`, `pages/team-page.tsx`;
`settings/hooks/` `use-job-types.ts`, `use-job-type-panel.ts`. Tests beside them, `apps/web/test`, `apps/web/AGENTS.md`. No DB tables.
