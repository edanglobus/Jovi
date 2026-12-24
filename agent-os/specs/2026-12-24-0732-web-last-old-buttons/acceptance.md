# Acceptance: the last old buttons of web Money, Notifications and Assign (B588)

Each line becomes one test with the same words. "v4 secondary" and so on is `Button` of `@jovi/ui/web` in that
variant, size `sm`. Table and sources: `shape.md`.

## Money

- [ ] Given a tech's panel with more lines, then Show more is a v4 tertiary button, and a press asks for the next lines once
- [ ] Given the next lines failed, then "Couldn't load more lines" shows with a v4 secondary Try again, and a press asks for them again
- [ ] Given several questions, then each has a v4 secondary Accept and pay, and a press opens that question's answer
- [ ] Given more questions than one page, then Show more is a v4 tertiary button, and a press asks for the next ones once
- [ ] Given the confirm step over a tech's lines, then Cancel is v4 secondary and Mark as received (or Mark as paid) is v4 primary, in that order, and it is the panel's only primary button
- [ ] Given the settle-up failed, then the v4 primary button reads Try again and a press sends it again
- [ ] Given the page is offline or the settle-up is on its way, then the confirm button is `disabled` and a press sends nothing, and Cancel still works

## Notifications

- [ ] Given an export that is ready, then Download is a v4 secondary button, and a press starts the file once
- [ ] Given the file is being asked for, then Download is `disabled` and a second press asks nothing
- [ ] Given the notices can't be read, then Try again is a v4 secondary button, and a press reads them again

## Assign

- [ ] Given the free techs can't be read, then Try again is a v4 secondary button, and a press reads them again
- [ ] Given Assign opened from Today and the job's day can't be read, then the alert has a v4 secondary Try again, and a press reads the day again

## Whole

- [ ] Given the files of Money, Notifications and Calendar, then none imports `Button`, `buttonStyle` or `offStyle` from `features/ui`
- [ ] Given everything these buttons did before, then their tests still pass unchanged
- [ ] Given 1440 and 390 px (real browser), then each button can be read, reached with Tab with its v4 focus ring, and pressed, and nothing is cut off

## Permissions

- [ ] Given someone without `job.change_amount_after_close`, then the questions show no Accept and pay; without `settlement.manage`, the tech's panel shows no confirm step, as before

## Out of scope

- Deleting the old `Button`, `buttonStyle` and `EmptyState` (B355, see `shape.md`)
- The bell, the tech rows of Assign, and the text and boxes around these buttons (inline styles, v3 colors)
- Any new word, state or size of a panel
