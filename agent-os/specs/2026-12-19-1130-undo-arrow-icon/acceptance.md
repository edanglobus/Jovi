# Acceptance: Undo arrow icon for the give-back banner (B271)

Each line becomes one test with the same words. Tests are written before code.

## `@jovi/ui`

- [ ] Given `Icon` with name `undo`, when it is typed, then `undo` is an accepted `IconName` (typecheck)
- [ ] Given the Icon `Names` story, when it renders, then it shows the `undo` arrow as drawn in Figma `Icon/undo`, head to the start side (visual baseline `components-icon--names.png`)

## Phone (owner)

- [ ] Given a given-back job, when Owner job shows the banner, then its icon is `undo` in the warning tone, not `chevron-back`

## Permissions

- [ ] No change: the banner still shows only to whoever may read the job detail (`job.view_all`), as B198 tests

## Out of scope

- Other Figma icons, SVG icons, the banner's words and data
