# 0016 The owner web is its own app in apps/web

Status: accepted (Edan, 2026-12-14); the "owners only" line is superseded by 0023
Date: 2026-12-14

## Context

The plan was one Expo app for iOS, Android and the owner web (react-native-web). The web designs
(`design/web/`) are a desktop tool: a sidebar, wide tables, drawers, a 1440 wide canvas. Phone
screens stretched to a desktop look poor, and react-native-web fights tables, hover, keyboard
focus and CSS. Billing (Stripe, paywall) must live only on the web because of app store rules
(`reference/business-model.md`), so the web already has screens the phone never shows.

## Decision (Edan)

- The owner web is a separate app, `apps/web`: React + Vite, a single page app (no SEO pages,
  no server rendering). Owners only; techs use the phone app
- `apps/mobile` is iOS and Android only. Its Expo web bits (`web` script, `app.json` web block,
  browser storage branches) are removed in a backlog item
- Shared through packages only (apps never import each other): `@jovi/shared` holds the API
  contract, types, the typed API client, business rules (money, phone, permissions, formats),
  constants and the design tokens. Screens and components are NOT shared with mobile
- `@jovi/ui` stays the React Native component library. Tokens move out of it into `@jovi/shared`
  so both apps read one source; the web turns them into CSS variables
- Billing (Stripe Checkout and Customer Portal, paywall screens) lives only in `apps/web`. The
  phone app only shows status and "Manage on web" where store rules allow
- Same rules as mobile: routes thin, `src/features/<f>/` with an `index.ts` door, TanStack Query
  for server data, every word through `t()`, tokens only, the API decides
- Router: TanStack Router (typed routes, fits TanStack Query). Small and reversible: the scaffold
  spec may change it and record why
- Config: Vite bakes `import.meta.env` into the build, which breaks "one build, many
  environments" (ADR 0009 for the API, `standards/global/config.md` for every app). The web reads its public settings at startup from a small
  `/config.json` served per environment, checked by one zod schema that fails fast. Same
  variable names as everywhere else (`standards/global/config.md`)
- Hosting: static files. Where (Cloud Run with a tiny static server, or a bucket + CDN) is
  decided in the infra item, not here

## Consequences

- Two UI code bases. Each screen is built twice where both apps have it (owner board, close job
  views), but each fits its device. Logic that would be copied goes down into `@jovi/shared`
- `pnpm boundaries` keeps web features behind their door and keeps React Native out of the web
- New commit scope `web`. New backlog rows B95-B107 build it in order: scaffold with config and
  login, shared tokens and client, owner layout, then dashboard and the other web screens
- Done specs that mention the "owner web build" (app shell, create job, tech offline, owner
  board) now mean `apps/web`; their phone notes on browser storage no longer apply
- Supersedes the "Owner web = same Expo app on web" line in the roadmap and product spec F7 and section 8
