# Shape: Phone message when the token leaves businesses out (B154)

Source: backlog B154 (F18 row), the follow-up B92 left in its "Out of scope" ("a phone message
telling the person some businesses are hidden; the claim is already in the token"). Design:
`design/mobile/new-new-job-extras-sign-out-and-notices/today-businesses-left-out-banner.png`
("Today / Businesses left out / Banner", N.5, Figma `209:8834`, approved 2026-12-18). Lane
mobile. No API route, no contract change, no table change.

## Problem

The token holds at most 20 businesses (ADR 0010, B40). Over the cap, the access token hook adds
`businesses_truncated: true` (B92, `specs/2026-12-14-2200-business-cap-signal`) and the API logs
it, but the person sees nothing: jobs of the left-out businesses just never show. V0 acceptance
says a tech in many businesses "sees jobs of both in one list"; when that can't hold, the phone
must say so.

## Answer (smallest one)

- **Read the claim (shared)**: `businessesTruncatedFromToken(accessToken): boolean` next to
  `businessesFromToken` in `packages/shared/src/auth/claims.ts`, exported from the auth door.
  Same rule as the API verifier: only the JSON value `true` counts; a missing claim, any other
  value or a token that can't be read gives `false` (never shows the notice by mistake, never
  throws). Display only, not a check
- **Session hook (mobile auth)**: `useSignedIn()` also returns `businessesTruncated` (read once
  per session, like `businesses`). A refreshed token without the claim hides the notice
- **Words (pure TS, tested)**: `leftOutNotice(truncated)` in `features/shell/left-out-notice.ts`
  answers `{ title, body }` from `t()` or `null`. Text from the design, without the count:
  - title `shell.leftOut.title`: "Some businesses are not shown"
  - body `shell.leftOut.body`: "You belong to more businesses than the app can load at once.
    Jobs from some of them are missing here."
- **UI**: a new `@jovi/ui` `Notice` component (Figma name from node `209:8834`; rename to match
  if Figma calls it otherwise): info icon in `colors.accent`, title `textStyles.headline`, body
  `textStyles.callout`, fill `colors.accentSoft`, `radius.lg`, `space` tokens. New `info` icon in
  `Icon`. Story in Storybook. Read as one block by screen readers (`accessible`, label = title +
  body). No button, no close (the design has none)
- **Screen**: `BusinessesLeftOutNotice` in `features/shell/components`, exported from the shell
  door, reads `useSignedIn()` and `leftOutNotice`, renders `Notice` or nothing. The Today route
  (`app/(tabs)/today.tsx`) renders it first, above the switch, offline bar and jobs, for owners
  and techs alike, also when Today has no jobs

## Why not

- No count of left-out businesses ("Jobs from 2 of them"): the token only has a yes/no flag, and
  the hook reads at most 21 rows, so nobody knows the count. Adding it is a claim and hook change
  plus a product call (see Out of scope)
- No new route (`GET /v1/me`): the claim already reaches the phone (B92 "Why not")
- Not on every tab: the design puts it on Today only

## Touches

`packages/shared/src/auth` (claims), `packages/ui/src/components` (`Notice`, `Icon`),
`packages/ui/src/index.ts`, `apps/mobile/src/features/auth` (`use-session`),
`apps/mobile/src/features/shell`, `apps/mobile/src/app/(tabs)/today.tsx`, `apps/mobile/src/i18n`.
No tables.
