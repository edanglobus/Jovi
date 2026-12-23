# Acceptance: the last shared web parts in the v4 look (B565)

Each line becomes one test with the same words. Looks and sources: `shape.md`.

## Settings header

- [x] Given an owner on Settings, then "Settings", "Your business, your team and your own account." and the links Business, Job types, My account and Help show as before
- [x] Given a tab is open, then only its link has `aria-current="page"`, and the tabs have no inline style
- [x] Given the router's own links on a tab under /settings, then only the open tab has `aria-current="page"`

## Error, loading and banner

- [x] Given ErrorState, then a `role="alert"` box holds the title as an h2, the body and a v4 primary "Try again" that runs `onRetry`, and no icon
- [x] Given ErrorState with its own title and body, then those show in place of the default ones
- [x] Given LoadingState, then the status line ("Loading…", or its `label`) and three `data-skeleton` blocks show with no inline style
- [x] Given a person who asked for less motion, then the web build's css stops the skeleton's pulse
- [x] Given each Banner type, then it shows its icon, title, body and that type's v4 colors, and a v4 secondary button that runs the action, off when `disabled`
- [x] Given an error or offline Banner, then its role is `alert`; given info, warning or success, then `status`

## Share choices and stepper

- [x] Given ShareChoices, then two native radios in one group carry the same names and lines as before, the picked one is checked, and a press on the other runs its pick once
- [x] Given two ShareChoices on one page, then a pick in one leaves the other as it was
- [x] Given the own share is picked, then "Lower share", "40%" and "Raise share" show in its card; given the default, then no stepper shows
- [x] Given ShareChoices is `disabled`, then both radios and both steps are off
- [x] Given PercentStepper, when − or + is pressed, then `onStep` runs with -1 or 1

## Failed log out

- [x] Given the log out failed, then the page shows the logo, the h1 "Log out", "We couldn't log you out. Try again." as an alert, "You are still logged in on this browser." and a Log out button that tries again
- [x] Given the log out is on its way, then the button is off and neither line shows
- [x] Given that page, then no mascot shows

## Whole

- [x] Given the files of these parts, then none has an inline style or reads `text`, `muted`, `iconTile`, the old `Button` or a v3 color, and `AuthCard` and `authStyles` are gone
- [x] Given `ui.css` and `settings-tabs.css`, then every color, and every focus ring, is a v4 variable that `@jovi/tokens` has
- [x] Given the web build, then the first load stays under its budget
- [x] Given 390, 900 and 1440 px (real browser), then the tabs, a banner with a button, the error, both share choices and the failed log out can be read and pressed, and nothing is cut off

## Permissions

- [x] Given someone who manages no business, then Settings shows only the My account and Help tabs, as before

## Out of scope

- `Dialog` and `OverPanel` (B549), the job drawer's buttons (B490), the old `EmptyState`, `Button`, `TextField`, `Pill` and `styles.ts` (B355)
- Any new word, state, tab (Notifications in the picture) or caller change
