# Shape: the web's words load with the section that uses them (B518)

## Problem

`apps/web/src/i18n/en.ts` holds 1,720 words for every section and is part of the first script. The
first load is 348,189 of 350,000 bytes (gzip), so B470 and B472 have no room. Without any words it
would be 325,651.

## Decision

`en.ts`, `i18n/index.ts` and every `t("jobs.x")` stay as they are. A small Vite plugin,
`apps/web/scripts/words-where-used.ts`, runs in `vite build` only:

1. It reads the words of `en.ts` (runs the file, so lists it takes from `@jovi/shared` count too) and leaves `en` an empty object in the build
2. Each word becomes a tiny module that puts itself into `en`
3. Each source file in `apps/web/src` (no package names a key) gets, as its first lines, an import of every word it names: a
   whole key in quotes (`"jobs.open"`), or every key that starts with the text before a `${`
   (`` `jobs.status.${status}` ``)

The bundler then places each word like any other module: with the page that needs it, once in a shared
file when two pages do. The words come before the code that names them, so also a `t()` at the top of a file works.

| Prototype build, then thrown away                       | First load  | Given back |
| ------------------------------------------------------- | ----------- | ---------- |
| Today                                                   | 348,189     | -          |
| A file per section, imported where a key of it is named | 338,699     | 9,490      |
| **A word at a time (chosen)**                           | **329,521** | **18,668** |
| No words at all (the floor)                             | 325,651     | 22,538     |

In the prototype all 1,720 words were placed, each built file could reach every word it names (4,422
uses, 0 missing), and the build had 90 files. The first load kept 260 words.

## Why not the others

- **A file per section, imported by hand** in page files: a panel used by another section (the job panel in
  Team, `features/ui` words of `team`, the New job drawer) needs its words listed there too. Forget one and
  a key shows on the screen
- **A file per section, imported by the build**: the first load names a few words of Jobs, Insights and
  Calendar, so it gets all of those sections. Fixing that means moving code in features with open PRs
- **A `t` per section**: changes the imports of every feature

One file in `src/features/` changes: `app.name` was named only by tests, so the tab title now uses it
(same text as `shell.logo`). Open PRs that add words to `en.ts` don't conflict.

## Never a missing word

- A wrong key still fails typecheck: `TextKey` is `keyof typeof en`, as today
- The build fails, naming the key, when no file names a word of `en.ts`: it is unused, or built in a way the
  build can't see
- The build fails, naming the file, on ``t(`${...}`)`` with no start of a key before the `${`, and on such a template outside `t()` when it fits a key

## Guard

The build fails when the first load holds more than `MAX_FIRST_LOAD_WORDS` words (300, 260 today),
with the count per section. The size check (`BUDGET_BYTES`, 350,000) stays and is not raised.
Autopilot default (Edan can change): one limit for all words, not a list per section.

## Dev and tests

`pnpm dev` and Vitest don't use the plugin: all words are there, no test changes. So what differs in the
build is checked on a real build in a test.

## A second language

Still open: `he.ts` is a `Partial` of `en`. It can load as one file before the app starts, only for the
people who use it, with `en` as the fallback. Not built here.

## Context

- Touches: `apps/web/scripts`, `apps/web/vite.config.ts`, `apps/web/src/i18n`, docs. No API route, no
  table, no screen
- Budget and check: B484, `agent-os/specs/2026-12-23-0014-web-split-bundle`
- Trap: a module id that ends like a key (`jobs.close.less`) is read as a stylesheet; end the ids in `.js`
