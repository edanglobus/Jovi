# Design (from Figma)

> **The Servlex look (2026-12-28)**: `v4/servlex-look/` has every screen of the approved look and its rules. Build new UI from it.
> `v4/app-2026-12-28/` is the app as released, for fixes until a page is rebuilt (rows B893 to B921). The folders below show the
> older v3 look.

> **Figma since 2026-12-29** holds only the Servlex look: page "02 Servlex look" (481:36). Edan had the older screens deleted, so
> their node links here open nothing; the pictures in this folder and the Figma version "Before deleting the old screens" have them.

The picture of every screen, exported from the Figma file
(https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk). **Look here first** when a task touches a
screen; read the Figma node for exact values. Last full sync: 2026-12-13 (all mobile and web
sections approved by the product owner that day).

```
design/
  INDEX.md               every screen by platform > flow > screen > state, with links (start here)
  manifest.json          every group and screen: Figma node, name, flow, state, notes, image
  tokens.md              colors, text styles, spacing, radius, shadows (Figma variable names)
  mobile/<section>/      phone screens (2x PNG) + README with notes per screen
  web/<section>/         owner and dispatcher web screens (1x PNG, 1440 wide) + README
  components/            design system, one picture per section + README with component names
  workflow/              workflow map per role, gap review status, open product questions
  brand/                 app icon and name
```

Screen names follow Figma: `<Platform> / <Flow> / <Screen> / <State>`. End-customer pages (SMS and
mobile web, no app) start with `Customer /`.

## Which section to read

| Need                                 | Mobile folders                                                | Web folders                                   |
| ------------------------------------ | ------------------------------------------------------------- | --------------------------------------------- |
| Main design of a feature             | the feature name (`today`, `payment`, `owner-companion-*`, …) | `01-…` to `08-…-owner-and-dispatcher`         |
| Empty, loading, error, offline, long | `states-<feature>`, `technician-state-coverage-…`             | inside the `0N-…` sections                    |
| Screens added in the gap review      | `new-*`                                                       | `new-*`                                       |
| Earlier web drafts (same areas)      |                                                               | `dashboard`, `dispatch-board`, `jobs-…`, etc. |

When two pictures of one screen differ, the `0N-…` web section and the `new-*` sections win over
the earlier web drafts. Log in, forgot password and Login & security:
`mobile/onboarding-and-login`, `mobile/new-account-access-and-roles`,
`web/new-communication-and-system-web` (spec `agent-os/specs/2026-12-13-0840-login`).
Web calendar Week view, assigning and moving a job, and the overlap dialog:
`web/calendar-week-and-assign` (approved 2026-12-14, issue #154).
Screens added 2026-12-18 for rows that waited on a design (settle-ups, job share, give-backs, new job
extras, sign-out warning, log in without phone code, web team actions, job correction, New job drawer,
breakdown cards): the four `new-*` folders dated 2026-12-18 (`mobile/new-settle-ups-…`,
`mobile/new-new-job-extras-…`, `mobile/new-log-in-without-phone-code`, `web/new-team-actions-…`).
Screens added 2026-12-20 (fix request Accept and pay, amount below parts, edit job, tech share row,
resend tech picker, erase a removed tech, new owner home, Google review link, change password,
username and email): `web/new-job-edit-money-fixes-erase-and-setup-web` and
`mobile/new-edit-job-and-login-edits`.
Screens added 2026-12-21 (close photo, big exports, Edit job button and job type picker, invite a tech,
tech share per job type, web job type share, export ready notice, Past members and erase):
`mobile/new-close-photo-big-exports-invite-and-job-edits` and
`web/new-job-type-share-big-exports-and-past-members-web`.
Business logo on receipts, customer emails and web Business details, the settle-up weekday (phone
Business settings, History, web Business details) and the close photo on a past job and the web job
drawer (B148, B195, B314): `mobile/new-business-logo-settle-up-day-and-close-photo` and
`web/new-business-logo-settle-up-day-and-close-photo-web`.

Sample data is the neutral "Bright Home Services" (home services pack); the product is
trade-neutral. The round **+** (New job) sits bottom right in the tab bar row and never covers
content.

## How agents use it

Designing or judging a screen, in Figma or in code: load the `impeccable` skill first.

1. Find the screens in `INDEX.md` (or search `manifest.json` by name or Figma id)
2. Open the PNGs for layout, then read the node with the Figma MCP (`get_design_context`) for
   spacing, tokens and text
3. Phone: build from `@jovi/ui` components (web pages: `apps/web`, ADR 0016) with the names in `components/README.md` and the tokens in
   `tokens.md`
4. Compare your screen to the PNG (Playwright screenshot, `new-screen` skill)
5. Product questions still open for a flow are in `workflow/README.md`. Do not invent the answer;
   build the screen and leave the rule behind a clear default or ask

## Keeping it fresh

Figma first, then the repo (product owner rule, 2026-12-13):

1. Every new or changed screen is designed in Figma first. No HTML mockups as the source
2. The product owner approves it. Approval is shown in Figma by adding
   `· approved YYYY-MM-DD` to the end of the section name. Whoever edits an approved section
   removes the marker first; the owner adds a new date to approve the change
3. Only then run the `design-sync` skill: it exports each section from Figma and rebuilds this
   folder with `scripts/design-export.py`. Changed Figma variables go to
   `packages/ui/src/tokens.ts` in a separate code PR (normal code rules)
4. Every later approved Figma change gets a new sync. Never edit the PNGs by hand

Sections without the marker are skipped and keep their last synced pictures. A group with
`stale: true` in `manifest.json` was approved, then lost its marker in Figma and is being changed:
do not build from it until it is approved and synced again. The sync trusts the marker: removing it
before editing is the editor's job. The design system is exported on every sync.
