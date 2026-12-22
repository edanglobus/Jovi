# 0022 One design system (v4) for web and phone

Status: accepted (Edan asked Claude to choose the design and the plan, 2026-12-22)
Date: 2026-12-22

## Context

Edan found the web and phone UI "AI-looking" and asked for one professional, Apple-inspired
system on both apps, with components reused and kept behind one door. Today the web has its own
small kit and about 450 inline `style={{}}` blocks (no hover or focus states), the phone uses
`@jovi/ui` on `StyleSheet`, and the Geist font in our tokens is never loaded, so both apps show
system fonts. Research: `agent-os/specs/2026-12-22-0100-ui-shift-v4/research.md`.

## Decision

- **Design v4, Ledger look (v4.4)** in Figma, page "08 New look · v4": warm paper page, white
  cards with crisp 1 px warm lines, deep ink navy (`#0E1B2B`) for text, white buttons with a fine
  border (main action: 1 px ink border; hover warm gray, pressed 97%), Jovi
  blue (`#155EEF`) only for logo, links, light actions (See more, info) and focus, evergreen
  (`#0B7A55`) only for money earned, statuses as dot + text, Apple's system font on Apple
  devices and Inter elsewhere (SF Pro files can't be bundled or served; tight tracking on
  titles, tabular numbers for money), Lucide icons, pill buttons, radius 12 for web cards, 16 for phone cards and sheets, no
  glass, gradients or glow. Motion: springs, press feedback, meaningful haptics, reduced-motion
  fallback. Edan chose it over glass and plain-blue variants on 2026-12-22 (finance apps earn
  trust with few colors that each mean something)
- **Tokens first**: one source (`@jovi/tokens`, DTCG JSON) generates the web CSS (Tailwind v4
  `@theme` and CSS variables) and `tokens.ts` for the phone. Screens use semantic tokens only
- **Web**: Tailwind v4 + shadcn/ui on Base UI, restyled to v4, TanStack Table for tables
- **Phone**: React Native Reusables on Uniwind if the spike (B337) passes on Expo SDK 58 /
  RN 0.88; if not, the same tokens feed the current `StyleSheet` components. Native tabs, native
  stack and native sheets from Expo Router, `expo-haptics` behind one `haptic()` helper
- **One door**: `@jovi/ui` (phone) and `@jovi/ui/web` (web) export the same component names and
  shared prop types. Apps never import vendor UI packages, raw hex colors or primitive tokens
  (lint rule, warning first, error at the end of the move)
- **Speed**: a performance baseline comes before any screen change and is re-run at the end
  (web bundle size and LCP, phone cold start and job list scroll)

## Consequences

- The move is a list of backlog rows (B337-B355), one PR each, screen by screen, so each change
  can be reviewed and reverted on its own
- Old and new styles live side by side during the move; the last row removes the old kits
- Dark mode is not in scope, but semantic tokens make it a token change later
- Supersedes the v3 direction in `agent-os/product/reference/design.md` (Geist, `#2F5BEA`)
