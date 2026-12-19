# Shape: Undo arrow icon for the give-back banner (B271)

## Scope

B198 (`agent-os/specs/2026-12-19-0410-give-back-reason`) put a give-back banner on the phone's
Owner job screen (`apps/mobile/src/features/owner-job/screens/OwnerJobScreen.tsx`), but `@jovi/ui`
had no undo icon, so the banner draws `chevron-back`. This item adds the icon and uses it there.

Approved design:

- **Owner job / Given back / Default** (S.4, `208:8468`,
  `design/mobile/new-settle-ups-job-share-and-give-backs/owner-job-given-back-default.png`): the
  banner starts with a curved return arrow in the warning tone, not a chevron
- **Components · Icons** (`41:415`, `design/components/06-icons.png`): `Icon/undo`, a curved
  arrow whose head points to the start side (left), its tail bending up and back. 24x24 box,
  1.75 stroke, round caps, like every icon there

## `@jovi/ui` (`packages/ui/src/components/Icon.tsx`)

- `IconName` gains `"undo"`; `Icon` draws it in `color` like the others (borders and small
  views, no icon font or SVG yet, as the file's header says)
- Drawing: an arc (a rounded border, top and end sides) for the curve, and a small chevron head at
  its start end pointing to the start side. Sized to sit in the same 20-24 px box as `info`
- Right-to-left: the arrow points to the start side, so it mirrors (as `chevron-back` does)
- The `Names` story in `Icon.stories.tsx` shows `undo` (and `info`, missing from it today); the
  visual baseline `components-icon--names.png` is updated on purpose (say so in the PR)

## App (`apps/mobile/src/features/owner-job`)

- `OwnerJobScreen`: the banner's icon is `<Icon name="undo" color={colors.warning} />`. Nothing
  else changes: words, tokens, layout stay as B198 built them

## Decisions (autopilot, small and reversible)

- The undo arrow mirrors in right-to-left: it means "back", like `chevron-back`
- No new component: the banner stays local to Owner job until a second screen needs it

## Out of scope

- Other icons of the Figma sheet; moving `Icon` to SVG
- Any change to the banner's words, data or the API

## Touches

`packages/ui/src/components` (`Icon`, its story), `packages/ui/visual/__screenshots__`
(`components-icon--names.png`), `apps/mobile/src/features/owner-job`. Tables: none
