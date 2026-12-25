# Acceptance: the last old buttons of web Money, Notifications and Assign (B588)

Each line becomes one test with the same words. "v4 secondary" and so on is `Button` of `@jovi/ui/web` in that
variant, size `sm`; only `ErrorState`'s Try again (the lines can't be read) is size `md`. Table and sources: `shape.md`.

## Money

- [x] Given a tech's panel with more lines, then Show more is a v4 tertiary button, and a press asks for the next lines once
- [x] Given the next lines failed, then "Couldn't load more lines" shows with a v4 secondary Try again, and a press asks for them again
- [x] Given several questions, then each has a v4 secondary Accept and pay, and a press opens that question's answer
- [x] Given more questions than one page, then Show more is a v4 tertiary button, and a press asks for the next ones once
- [x] Given the confirm step over a tech's lines, then Cancel is v4 secondary and Mark as received (or Mark as paid) is v4 primary, in that order, and it is the panel's only primary button
- [x] Given a tech's lines can't be read, then Try again is v4 secondary beside Close week and in the confirm step, whose button stays the panel's only primary one, and a press reads the lines again
- [x] Given a tech's lines can't be read and there is nothing to settle, then Try again stays v4 primary
- [x] Given an owner with `settlement.manage` opens a tech with a balance of 0 whose lines can't be read, then Try again is v4 primary
- [x] Given the settle-up failed, then the v4 primary button reads Try again and a press sends it again
- [x] Given the page is offline or the settle-up is on its way, then the confirm button is `disabled` and a press sends nothing, and Cancel still works

## Notifications

- [x] Given an export that is ready, then Download is a v4 secondary button, and a press starts the file once
- [x] Given the file is being asked for, then Download is `disabled` and a second press asks nothing
- [x] Given the notices can't be read, then Try again is a v4 secondary button, and a press reads them again

## Assign

- [x] Given the free techs can't be read, then Try again is a v4 secondary button, and a press reads them again
- [x] Given Assign opened from Today and the job's day can't be read, then the alert has a v4 secondary Try again, and a press reads the day again

## Whole

- [x] Given the files of Money, Notifications and Calendar, then none imports `Button`, `buttonStyle` or `offStyle` from `features/ui`
- [x] Given everything these buttons did before, then their tests still pass unchanged
- [x] Given 1440 and 390 px (real browser), then each button can be read, reached with Tab with its v4 focus ring, and pressed, and nothing is cut off

## Permissions

- [x] Given someone without `job.change_amount_after_close`, then the questions show no Accept and pay; without `settlement.manage`, the tech's panel shows no confirm step, as before

## Out of scope

- Deleting the old `Button`, `buttonStyle` and `EmptyState` (B355, see `shape.md`)
- The bell, the tech rows of Assign, and the text and boxes around these buttons (inline styles, v3 colors)
- Any new word, state or size of a panel
