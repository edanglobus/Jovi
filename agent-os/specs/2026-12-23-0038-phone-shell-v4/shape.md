# Shape: phone shell v4 (B351)

Backlog row B351. Umbrella `2026-12-22-0100-ui-shift-v4` (approved), sheet pick `2026-12-22-0200-ui-v4-spikes`
(#612: Expo Router `formSheet`), building blocks `2026-12-22-2011-phone-primitives` (B350). Pictures:
`design/v4/ux-review/phone-{owner-today,tech-today,money,new-job}.png`, `design/v4/onboarding/phone-me.png`,
`design/v4/tech-accounts/phone-add-job-undo.png` (the toast over the bar). They win over `screens-ledger.png`.

**The shell only.** Today's screens keep their content and v3 parts inside it. B352, B354, B377 to B381 move them.
No API, contract or table change.

## What a person sees

- A white bar floats at the bottom: Today, Jobs, Money, Me. The open tab sits on a soft blue pill
- Beside it a round white "+" (New job), on every tab, only for someone who may create a job. It replaces the
  wide New job button on Today
- Each tab starts with a large title on the warm page color. Content scrolls under the bar, and its last row
  stops above it
- New job opens as a native sheet. "Job sent" with Undo, and "Job given back", show above the bar on every tab

## Parts

### `packages/tokens`

- New semantic color `bg/brand-selected` = `brand/50` #EFF4FF: the picked tab (B379's picked chip uses the same).
  `bg/brand-subtle` is brand/25, paler than drawn; `status/info-bg` has the hex but another meaning. New contrast
  pair: `text/link` on it

### `@jovi/ui` (phone), text props only, no `t()`

| Name      | Props                                                                                                                                              |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TabBar`  | `items` `{id, label, icon}[]`, `active`, `onSelect(id)`, `action?` `{label, icon, onPress}`, `bottomInset`; also exports `tabBarRoom(bottomInset)` |
| `TabPage` | `title`, `subtitle?`, `start?` (logo), `end?` (a button), `topInset`, `children`                                                                   |

`TabBar`, from the drawings (393 wide):

- 64 high, 8 from the sides, fully round, white, `border/default` line, `FLOAT_SHADOW`. Tabs share the width, 6 inside
- A tab: icon 22 over a caption label (12, `font-[600]`; the drawing's 10 is under our 12 pt rule), `text/secondary`.
  Open: `text/link` on a `bg/brand-selected` pill, 52 high
- `action`: 64 round, 12 after the bar, white, 1 pt `text/primary` line, icon 24. No `action`: the bar takes the
  whole row (not drawn, see Questions)
- It stands `max(bottomInset, 12)` above the screen's end. `tabBarRoom` = that + 64: where the bar's top is
- It lies over the page (`absolute`), and lets touches beside it through (`box-none`)
- The pill moves on the press spring (350 ms); a press scales to 97%. Reduced motion: it jumps, no scale. React
  Native's `Animated` with the native driver, as `usePressScale`; **no Reanimated, no new native module, no new
  development build**. The one spring and its reduced motion rule move to a small shared motion helper
- Roles: `tablist`, `tab` with `aria-selected`; the action is a `button` outside the list
- Height is fixed so `tabBarRoom` is true, so the labels grow with system text only to 1.2 (iOS's own tab bar
  does not grow them at all)

`TabPage`: `bg/page`, title `text-large-title` (34/41, 700) with `role="heading"`, subtitle `body` in
`text/tertiary`, title 20 from the side, content 16, 16 between blocks (14 under the title, as drawn). The title stays in place while the content
scrolls, as today.

### `features/shell`

- `tabs.ts`: `APP_TABS` gets its icon per tab (home, briefcase, wallet, user). One list, still no role input
- `AppTabBar`: maps Expo Router's `state` to `TabBar`. `pressTab` (plain .ts) sends `tabPress`, then opens the tab
  unless it is open or the event was stopped: the same rule as the default bar
- `TabScreen` gets thinner: `TabPage` + notice + offline bar + content. `scroll` puts the content in a ScrollView with
  the bar's room; a tab whose content scrolls itself leaves it out. New `subtitle` for B352 and B381
- `useTabBarRoom()` = `tabBarRoom(insets.bottom)` for the lists that scroll themselves
- `AboveTabBar`: a `box-none` layer that ends at the bar's top. The two toasts sit in it unchanged
- `sheetOptions(detents?)` (plain .ts): `formSheet`, grabber, `radius/phone-card` corners. Every v4 sheet route uses it,
  so B377 adds one line

### `features/new-job`

- `NewJobButton` becomes `useNewJobAction()`: `null` without `job.create`, else label, icon and press. Logic in a plain
  `new-job-action.ts` over the existing `jobBusinessId`. It uses `router.navigate`, so two quick taps open one sheet

### Routes

- `(tabs)/_layout.tsx`: `Tabs` from `expo-router/js-tabs` (the `expo-router` export is deprecated in SDK 58) with
  `tabBar`, then `AboveTabBar` with both toasts. `useOutboxRounds()` and `usePushSignUp()` stay as they are
- `_layout.tsx`: `new-job` gets `sheetOptions()`
- `today.tsx`: no `action`, no toasts; `scroll` when neither the board nor the calendar shows. `me.tsx`: `scroll`

### One line in other features

`OwnerBoards`, `OwnerCalendars`, `JobsList`, `BalanceCards`: `paddingBottom` becomes `useTabBarRoom()` plus the gap they
have. Nothing in `features/notifications` (#772) or `features/tech-job` (#773, #767) changes: `HandBackToast` only moves
from the Today route to the tabs layout.

## Decisions

- **JS tabs, not Expo's native tabs**: native tabs draw the system's glass bar and can't be the drawn white bar with a
  round button beside it. The research (umbrella) preferred native; the approved drawing came later and wins.
  Screens, the root stack and sheets stay native
- **Native stack stays as it is**: the root is already Expo Router's native stack. Its own large title is iOS only and
  has no drawn place for subtitle and logo, so `TabPage` draws it on both. Pushed pages keep their own
  header until their row
- **Tabs for owner and tech are the same four** (`standards/mobile/features.md`, both Today drawings). What differs is "+",
  read from `useSignedIn().businesses` at every render, so a refreshed token shows or hides it at once. A tech has no
  `job.create` by default, so no "+" until B436. The API checks again
- **New job's sheet is full height now** (detent 1), not the drawn 82%. Today's long form has its own keyboard padding,
  measured from a full sheet; at 82% the Send button could sit under the keyboard. B379 brings the short form and
  the drawn height. Its Close button stays until then
- **Delete account, invite a tech and the push explainer stay `modal`**: long or typed flows, not drawn as sheets,
  and their rows move them. The React Native `Modal` sheets (filters, saved sets, cancel) too
- **The logo stays beside Today's title**: Edan asked for the logo in both apps after these screens were drawn
- **Bottom gap**: the drawing lets the bar sit 7 pt into the home indicator's space. We stay out of it, so Android's
  three buttons never cover the bar
- **Now the Me tab scrolls**: without it, Log out would hide behind the bar. A tech with many offers can scroll too

## Must not break

Route names and paths (`/today`, `/jobs`, `/money`, `/me`, `/new-job`, `/join`), the guards, `index`, the start tab,
Android back (to Today first), a push tap that opens an offer or a job, the invite link signed in and out, `/new-job`
opened from a calendar slot or a customer card, the offline bar and its count, saved moves sent while the tabs are open.

## How it is tested

- Plain .ts logic: vitest in `apps/mobile`. Wiring of routes: the source is read, as `delete-account.test.ts` does
- `TabBar`, `TabPage`: vitest through react-native-web, Playwright on Storybook (`Phone/TabBar`, `Phone/TabPage`), and
  `scripts/phone-ui-metro.test.mjs` for iOS and Android classes
- Needs a real phone (in the PR, not claimed): sheet drag and keyboard on New job, Android three buttons, the
  bar over the Android keyboard on Jobs, VoiceOver and TalkBack

## Not drawn, so left out

- The bar shrunk on scroll down (named on the Motion card, no picture)
- A bell on Today (only in the replaced `screens-ledger.png`)

## Questions for Edan (we build the default)

1. Someone who can't create a job has no "+". Default: the bar takes the whole width
2. The bar that shrinks on scroll: draw it, or drop it? Default: it does not shrink
