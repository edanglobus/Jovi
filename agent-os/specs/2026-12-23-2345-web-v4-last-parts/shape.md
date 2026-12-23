# Shape: the last shared web parts in the v4 look (B565)

Part 2 of B348 (`../2026-12-23-1931-web-customers-team-v4/shape.md`). Look only: words, states, roles,
focus and what is sent stay as they are. No route, contract, table or permission.

Pictures, approved by Edan on 2026-12-22: `design/v4/onboarding/web-settings-job-type-open.png` (tabs),
`design/v4/side-panel/web-team-member.png` and `design/v4/invite-tech/web-invite.png` (share choices,
stepper), `design/v4/side-panel/web-job-not-loaded.png` (error), `design/v4/login/web-log-in-wrong-password.png`
(bare page with a red line). Rules: `../2026-12-22-0100-ui-shift-v4/shape.md`.

## What changes

The change is inside each part. Callers keep their code; no file of `features/jobs`, `estimates`, `calendar`,
`money` or `dashboard` is touched.

| Part             | From `@jovi/ui/web`                       | Look                                                                                                                                      |
| ---------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `SettingsHeader` | `PageHeader` (already)                    | Tabs stay links in a `nav`: 14 px, radius 8, picked on `bg/selected` with ink text, others `text/secondary`, focus ring                   |
| `ErrorState`     | `EmptyState` with no icon, primary Button | Title, line, Try again, in a `role="alert"` box. The red icon tile goes: the picture has none                                             |
| `LoadingState`   | none                                      | Same line and three blocks, on `bg/selected`, radius 12. No pulse under reduced motion                                                    |
| `Banner`         | `Icon`, secondary Button `sm`             | Same layout and roles; fills `status/*-bg`, icons `status/*`, offline on `bg/selected`; radius 12                                         |
| `ShareChoices`   | none                                      | White cards, 1 px `border/default`, radius 12; picked `border/brand`; 14 px title over a `text/tertiary` line; blue radio                 |
| `PercentStepper` | `Icon`                                    | Ink − and + (32 px round, focus ring), 14 px semi bold number, tabular. The pill around it stays in `ShareChoices` only, as in jobs today |
| `LogOutCard`     | `FormPage`, `FormNote`, Button `xl`       | As log in: logo, title, the red line, the neutral line, Log out. No side picture                                                          |

Looks are classes with v4 variables: `features/ui/ui.css` for the shared parts, a new
`features/settings/settings-tabs.css` for the tabs. No inline `style`, no `text()` in these files.
`AuthCard.tsx`, auth's `components/styles.ts` and `styles.test.ts` lose their last user: delete them.

## Decided by autopilot (small, easy to change)

- **"Your business, your team and your own account." stays** under Settings: `v0-release/web-delete-account.png`
  has it, the newer onboarding pictures don't, and this row keeps every word
- **No new part in `packages/ui`**: `Segmented` and `ChoiceTiles` are radios without a link or a stepper inside,
  and each look here has one user. Classes in the feature, as `job-types.css` does
- **Banner and loading have no v4 picture**: they keep their layout and only take v4 colors, radius, type and
  Button. Loading keeps its pulse; it stops under reduced motion (ui-shift-v4, Motion and feel)
- **A Banner's button is secondary**: one primary per page. This is the banner half of B490; its job drawer
  half stays there
- **The failed log out has no mascot**: he is never beside an error (`apps/web/AGENTS.md`)
- **`RouterLink` is `exact`** (found in the browser): the router put `aria-current` on Business on every tab, and the
  v4 look reads that mark
- **`ErrorState`'s `minBlockSize` goes**: nothing but its own test uses it

## Existing tests that change

| File                             | What changes                                                                                              |
| -------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `ui/components.test.tsx`         | Banner's colors are read as its type's mark and the css; the `minBlockSize` test keeps only its body line |
| `auth/components/styles.test.ts` | Deleted with `authStyles`                                                                                 |
| `auth/pages/auth-pages.test.tsx` | Its last check: auth now has no color of its own (they were in `authStyles`)                              |

Every other test passes unchanged, also those of jobs, money, team, setup and `session-end.dom.test.tsx`.

## Old look that remains, for B355

- `features/ui`: `EmptyState`, `Button` with `buttonStyle`, `TextField`, `Pill`, `SideCard`, `CustomerCard`, and
  `styles.ts` (`text`, `muted`, `iconTile`, `cardStyle`, `drawerCard`), with the v3 `tokens.css` they read
- B549: `Dialog`, `OverPanel` and the photo. B490: the job drawer's buttons
- Inline styles in the features that call them (`biome check` lists them)

## Touches

`apps/web/src/features/settings` (`components/SettingsHeader.tsx`, `settings-tabs.css`),
`apps/web/src/features/ui`, `apps/web/src/features/auth/components`, `apps/web/AGENTS.md`. No DB tables,
not `packages/ui`.
