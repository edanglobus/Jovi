# Shape: offer page, hand back, canceled job, photo sheets and state cards in v4 (B642)

Part 2 of B354 (list in `2026-12-24-0642-phone-last-screens-v4/shape.md`, #901). **The look only**: what each page reads, sends,
opens and may do stays, and so does every word. No API, contract, table, permission or `en.ts` change. No v4 picture draws
these pages, so they are built from the v4 parts the way Today (`design/v4/ux-review/phone-tech-today.png`), the job page
(`phone-tech-job.png`), sheets (`phone-assign-tech.png`) and "Don't miss a job" (#901) are.

## What moves

All of it is in `features/tech-job`: after this item no file there uses the old kit (`LegacyButton`, `StateCard`, `Notice`,
`TextField`, `colors`, `textStyles`, and the v3 `space` and `radius`). `features/photos` has no screen.

| File                       | Now                             | v4                                                                                                                                                                                                   |
| -------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OfferScreen`              | own card at the bottom          | `Card` at the bottom with the words of Today's offer card: label, title, line (red when urgent), `FormNote` for the locked line and errors, `CardButtons`: Pass `secondary`, Accept job `primary`    |
| `Message`                  | centered words                  | a `Card` in the middle: title (a heading), body, Back to Today `secondary`                                                                                                                           |
| `StateView`                | centered words                  | `ReadNote` in the middle, Try again as before; only "failed" is red                                                                                                                                  |
| `CanceledJob`              | two own cards                   | `TabPage` (title, meta), a scroll with a `GroupCard` titled "#1042 · Key Pro": a `ListRow` for who, when and why, then Money, Schedule and Customer with their `value`. Back to Today `secondary`    |
| `HandBackScreen`           | own page, `TextField`           | `SheetPage` with "Give job back"; a `GroupCard` (the question, `line` who sees it) of `ListRow`s with `picked`; `Input` for the note; the answer (`ReadNote`) and both buttons in the footer         |
| `ReasonRow`                | own radio row                   | deleted, `ListRow` `picked` is the v4 radio                                                                                                                                                          |
| `LocationViews`            | own pages with sign characters  | `SheetPage` as "Don't miss a job": `lead`, a `GroupCard`, both buttons in the footer, the main one first. Explainer: `CheckRow`s. Denied: a `ListRow` with the warning icon, and the row to settings |
| `PhotoSheet`               | own rows                        | same bottom sheet, v4 colors and radius; Take and Choose as `ListRow`s in a `GroupCard`, Remove photo a red `TextLink` under it, Cancel `tertiary`                                                   |
| `PhotoFull`                | `LegacyButton`, `colors`        | `Button` `secondary`, tokens                                                                                                                                                                         |
| `OutboxBar`                | own box, red words              | a `GroupCard` read as an alert, a `ListRow` per change with the warning icon and Dismiss at its `end`                                                                                                |
| `HandBackToast`            | v3 colors                       | v4 tokens, same place and time                                                                                                                                                                       |
| `JobScreen`                | `Notice`, v3 page               | the shell's `AlertRow` with the clock icon; loading and gone on the page frame below                                                                                                                 |
| `OfferCards`,`NextJobCard` | `StateCard` (Today's two reads) | `ReadNote`                                                                                                                                                                                           |

## Shared parts

- Nothing new in `@jovi/ui`: it has every part (B355 deletes the old ones after B643 to B645)
- `features/shell`: its door also exports `AlertRow` (it exists). `test/screen.fake.ts` gets `AlertRow`, `CheckRow` and
  `useLockedSheetInsets` in its `shell()` when a test needs them
- `tech-job/components/FullPage.tsx` (new, small): safe area, v4 page color, a scroll that fills the page, `at` "middle" or "bottom".
  For the offer, `Message` and `StateView`. A long text no longer runs off the page
- `TodayCard.tsx`: its words (label, `end`, title, line) become `CardWords`, which the offer page uses without the press

## Traps for the builder

- The photo picker opens only after the sheet has gone (iOS `onDismiss`, B67). Keep `Modal`, `picked` and the Android branch as they are
- `LocationExplainer` and `LocationDenied` are drawn in a full screen `Modal` (Today) and in place of the page (job page): room at the
  top is the safe area's in both, not `useLockedSheetInsets` (0 on an iPhone)
- Offer: Accept and Pass are both off while one is on its way, and only the pressed one shows the spinner. No address, phone, customer
  or price before Accept (F2)
- Hand back: "Give this job back" is off only after "No reason selected", until a reason is picked. The note can't be typed while it sends
- "gone" stays before held data on the job page (8.6): `job-screen.test.ts` reads the order in the file
- Rows in one fragment get no lines between them in a `GroupCard`

## Size

Base = the PR's merge base, exported with CI's flags (`--clear --source-maps`). Fewer style sheets, no new component, icon or word: this
item must not make iOS or Android bigger. About 70 KB are left under the limit, which is not raised. Expected diff: about 550 lines
of code, so one PR. If it grows past 600, leave `OfferCards` and `NextJobCard` to B645.

## Defaults (autopilot, small and reversible)

- No back button is added to the offer page: a new action is not "look only". The swipe and Back to Today stay as they are
- Give this job back is `destructive` red, Keep the job `secondary`; after a failure Try again is `primary`
- The hand-back's answer moves from the top of the page to over the buttons, as on every v4 form: there it is in sight
- "No reason selected", loading and offline are not red, only a failed send is (as today)
- The canceled job's soft red card becomes a plain card: v4 has no colored cards. Its header "#1042 · Key Pro" is the card's title
- Location: the main button comes first, "Not now" and "Continue without" are `tertiary`, as in "Don't miss a job". The arrow picture goes
- Not sent changes: ink words with a warning icon in place of all red words
- The three reasons stay one radio group named "Reason", on the `GroupCard`
- While the hand-back is sent, its "Giving the job back…" words stand over the buttons too
- `PartsEditor`, `PaidCard` and `SplitCard` take their sizes from `tokens` too (same numbers)
- Take and Choose have a chevron (they open something); Remove photo acts at once, so it is no row
- Read aloud (each is small and says more, not less): the settings row of the location page reads its path too; loading, failed and
  offline words are announced when they show; the title of the offer and message cards and the canceled job's number are headings
- The waiting move stays one stop for a screen reader (`AlertRow` `accessible`), and the hand-back's answer stays one alert with both
  sentences

## Not here

Left to rows that exist: Job actions, cancel sheet and the board's state card (`features/board`), "Job sent" toast, `CustomersNote`,
`ListState` and calendar state cards (B645); past job's full photo and close photo card (B644); owner job and Help (B643); deleting the
old kit and `@jovi/ui`'s `StateCard` (B355); dark colors (B674). **No new follow-up row is needed.**
