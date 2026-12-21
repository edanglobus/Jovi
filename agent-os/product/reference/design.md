# Design (summary of the Figma file)

> **Superseded for look and tokens by design v4 (ADR 0022, `design/v4/`)**: Inter instead of Geist,
> Jovi blue `#155EEF`, cool grays. The information architecture below still holds.

Source: Figma file "Jovi" (https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk), state on
2026-12-12. Figma wins over this file and over spec 6.5 for anything visual. Build screens with
the `new-screen` skill, which reads the frame from Figma.

> Newer (2026-12-13 sync): the file was restructured and grew (states, gap-review screens, web
> for owner and dispatcher, customer pages). For current screens, tokens and open questions use
> `design/INDEX.md`, `design/tokens.md` and `design/workflow/README.md`; where they differ from
> this summary, they win.

## Direction (v3, chosen by Edan)

AI-native and professional, like the Claude and ChatGPT apps, with iOS "Liquid Glass" touches:
glass sheets and a floating tab bar. Not "AI-looking" decoration, simple and calm. Earlier v1
(IBM Plex) and v2 (homey, Fraunces) were rejected and are archived.

- Font: **Geist** only. Text at least 12 pt. (SF Pro is blocked until the Apple font license is
  accepted in Figma)
- Colors: background `#F2F2F4`, accent blue `#2F5BEA`; color only for status and money.
  Tokens live in `packages/ui/src/tokens.ts` and mirror the Figma variables `Jovi v3/Color` and
  `Jovi/Space & Radius` (synced 2026-12-12). Storybook shows them: `pnpm --filter @jovi/ui storybook`
- UI language: US English
- Taps at least 44 px; every screen has a title and a subtitle that says what it does
- Sample data: business "Key Pro Locksmith", owner Avi, techs Dani, Mike, Carlos. Every section is
  tagged "Sample data · Locksmith pack": the product is trade-neutral

## Information architecture

- Same 4 tabs for owner and tech: **Today · Jobs · Money · Me**
- Create with "+" or the command bar. Calendar is a view inside Today. Insights = Money > This month
- No hamburger on phone. Sidebar only on iPad and web
- Web is for owners only; techs use the phone app
- Inventory (V1) sits under Me > Business on phone, as a sidebar item on web

## Pages

| Page                            | Holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| App · Screens (iPhone)          | 00 Start here; 01 Create a job; 02 Job offer & dispatch; 03 Close the job; 04 Owner today & dispatch; 05 Money & balances; 06 Calendar; 07 Monthly insights + Ask Jovi; 08 Search & filters; 09 Guidance & states; 10 History & export; 11 Inventory (V1); 12 Trade Packs                                                                                                                                                                                                                                                |
| Web · Screens (owner)           | W1 Dashboard; W2 Calendar; W3 Jobs table + drawer, New job drawer; W4 Money + settlements; W5 Insights; W6 Customers; W7 Team & settings; W8 Excel import (V1); W9 iPad; W10 Inventory (V1)                                                                                                                                                                                                                                                                                                                              |
| Components · Jovi design system | Sections 00-16: tokens, text styles, 44 icons, Button, IconButton, Input, SearchField, Chip, StatusBadge, Toggle, Segmented, Avatar, ListRow, TabBar, TopBar, StepProgress, Toast, Card, StatTile, InsightCard, BarRow, SectionHeader, CommandBar, SheetHeader, BottomSheet; 12 Messages & overlays (Tooltip, Banner, Dialog, EmptyState); 13 Patterns & conventions; 14 Web (WebSidebar, PageHeader, TableRow, Drawer); 15 Inventory (Stepper, ItemRow, LocationPicker); 16 Trade Packs (field set, PackTag, TradeCard) |

Component names in `packages/ui` match these names exactly. Screen frames are numbered `N.M`
(e.g. 03.2) and specs refer to them by that number.

## Overlay rules (from 13 Patterns)

Toast for done actions, tooltip for first-time hints, confirm dialog for destructive actions,
action sheet for choices, bottom sheet for forms, banner for lasting state (offline, read-only),
empty state with one clear action. Ask for notification permission only after an explainer.
