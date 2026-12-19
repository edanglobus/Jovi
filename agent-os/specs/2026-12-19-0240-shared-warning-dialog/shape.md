# Shape: Shared warning Dialog in @jovi/ui (B253)

## Scope

Three feature files draw the same centered warning dialog, copied line for line (PR #368 review
finding, rule of three in `standards/global/reuse.md`):

- `apps/mobile/src/features/money/components/SettleDialog.tsx` (design node `20:311`,
  `design/mobile/owner-companion-balances/balances-confirm-settlement-dialog.png`)
- `apps/mobile/src/features/new-job/components/OverlapDialog.tsx` (node `51:776`,
  `design/mobile/owner-companion-calendar/calendar-new-calendar-slot-overlap-warning.png`)
- `apps/mobile/src/features/shell/components/SignOutDialog.tsx` (node `209:8710`,
  `design/mobile/new-new-job-extras-sign-out-and-notices/me-sign-out-unsent-changes.png`)

This item moves the look into one `Dialog` in `packages/ui/src/components/Dialog.tsx`, exported
from `@jovi/ui`, with a story and a visual baseline, and makes the three screens use it. The three
feature files are deleted. Refactor only: same words, same buttons, same look, same behavior. No
route, no table, no API change.

## Figma

No new Figma node. The Figma library already has the Dialog: "Components · Messages & Overlays"
(node `62:842`, picture `design/components/14-messages-and-overlays.png`, variants
`Type=Confirm` / `Type=Destructive`; the "Mike is busy then" card is this dialog). The story's
`parameters.design` points at `62:842`, like `StateCard.stories.tsx`. No Figma call needed.

## The component (what it draws, taken from the three copies)

- `Modal` (transparent, fade), ink shade at 40% (no scrim token yet), card centered with
  `space.xxxl` side padding: `surface`, `radius.lg`, `space.xl` padding, `space.md` gap
- Warning icon circle 44 x 44, `warningSoft` fill, `!` in `headline` `warning` (the "!" glyph
  the three copies draw today; no word, so no i18n key)
- Title `title2` ink centered (`accessibilityRole="header"`), body `callout` inkMuted centered,
  optional failed line `callout` danger (Settle "Couldn't complete settlement")
- Main action: `Button` accent, full width. Second action: `Button` ghost, or red text
  (`headline` danger, 44 pt tap) when marked danger (sign-out "Sign out and drop them")
- Each action takes `label`, `onPress`, optional `loading` and `disabled`
- `onClose` is required: the Android back button calls it (each screen passes its safe choice:
  Cancel, Pick another tech, Stay signed in)
- Hidden when `visible` is false; the card is `accessibilityRole="alert"`

## Decisions

- Props are words and handlers only; the screens keep their word helpers (`settle.ts`,
  `assign.ts`, `sign-out-warning.ts`) and pick the button text (e.g. Settle's "Try again")
- The three `*.icon` i18n keys (`money.settle.icon`, `newJob.overlap.icon`,
  `me.signOutUnsent.icon`) go away with the files that read them
- Guard test (like B249) in `apps/mobile`: no feature file draws its own warning dialog
- The Figma triangle `Icon/alert` glyph is not drawn yet; the shared Dialog keeps today's "!"
  (see Out of scope)
