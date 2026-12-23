# Shape: an empty slot on the web Calendar starts New job (B536)

Source: `../2026-12-23-0651-calendar-customers/` ("A click on an empty slot still starts a New job there",
approved by Edan 2026-12-23) and `reference/product-spec.md` F11 ("tap an empty slot to create a job with
time and tech filled"). The rules are the phone's (B137, `../2026-12-15-0110-calendar-slot-new-job/`).
No API, contract, table or permission change. No new screen: the grid of B504 and the form of B380.

## Day

- Each half hour with room in a column is a slot. A press opens New job at its start, in the business's
  time zone (`businessTimeToUtc` from the calendar's day), with the column's tech
- **Not a slot**: one that has started (its start is now or earlier), and one that a job in that column touches.
  Any job that is drawn counts, a canceled one too: its block covers the slot
- **Needs a tech** column, or no `job.assign`: the time and no tech
- No `job.create` in the calendar's business: no slots

## New job

`useOpenNewJob()` gives `(customer?, slot?)`, with `NewJobSlot = { businessId, scheduledAt, techId: string | null }`.
The shell passes the slot on as it does the customer. Nothing goes in the URL. `() => openNewJob()` stays the plain opening.

| Slot                                 | When                        | Who gets it                                                                                      |
| ------------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------ |
| A tech's                             | Pick a day, day and time in | One tech, that tech                                                                              |
| The caller's own, with `job.accept`  | same                        | Me (One tech never lists the caller)                                                             |
| No tech, or own without `job.accept` | same                        | No tech is kept: One tech and Me go back to All free techs. All free techs and Decide later stay |

- The form works in the slot's business. Without `job.create` there it is a plain opening, as for a customer
- A saved draft keeps its id and all else typed (phone, address, job type, notes). The slot is put in once
  per opening. It is saved with the first change, so closing at once leaves the old draft.
  The customer lookup's fill is no change: until the person changes something nothing is saved
- New job dims the page, so no slot can be pressed while it is open
- A tech who is busy (a long job, or one made since) answers `tech_busy`: today's dialog. A tech who takes no
  offers can still be given a job, as today. A tech the board no longer has: nobody is picked. The API decides

## Week

A row per tech and a column per day has no hour, so there is no slot time to fill in. A press on the empty
part of a cell opens that day in Day, as on the phone and as the day's head does.

## Keyboard and screen reader

A slot is a shortcut for the mouse and touch: not a tab stop and not read out (up to 24 per column would stand
before the jobs). New job in the toolbar opens the same form, where When and Who gets it fill in the same. In
Week the day's head is the button. The column can hold the focus (`tabIndex` -1, no stop), so closing New job
goes back there and not to the top of the page: to its first job's button, or the column itself with no jobs.

## Decided by autopilot (small, Edan can change)

- **No question first**: the phone asks "New job at 6:00 PM with Mike?" since a tap is easily a slip. The source
  says the click starts New job, and there the time and tech show and nothing is sent
- **A half hour a job touches is no slot**: the phone looks only at the tapped minute, so under a job that ends at
  2:45 it offers 2:30. Here that would book over the job. The next free slot is 3:00
- **No tech clears a kept tech**: the phone leaves an old draft's tech on a Needs a tech slot. The press says "no tech"
- **Look**: a slot gets the pointer and the hover color (`bg-bg-hover`, as the Week's day head); no words, none are drawn
- **An open job panel stays** beside the page under New job, as with the toolbar's button

## Files

- `packages/ui/src/web/CalendarDay.tsx`: a column takes `slots?: { startMinute, onPick }[]`, drawn under the
  blocks, 30 minutes tall, `aria-hidden`. `CalendarWeek.tsx`: the cell's empty part calls the day's `onOpen`.
  Stories; with no pointer the pictures do not change
- `apps/web/src/features/calendar`: `slot.ts` (`SLOT_MINUTES`, which half hours are slots, the slot as New job
  gets it), `blocks.ts`, `CalendarGrid`, the page
- `apps/web/src/features/ui/new-job-opener.ts`, `features/shell/components/AppShell.tsx`,
  `features/new-job` (`NewJobForm`, `form.ts` `withSlot`, `hooks/use-new-job.ts`)
- `apps/web/AGENTS.md`, `packages/ui/AGENTS.md` if a line there turns wrong

`features/customers`, `jobs`, `team` and `settings` are not touched: the customer stays the first argument.
The phone's `slot.ts` stays: its input is a tapped minute, and the time code both need is in `@jovi/shared`.
