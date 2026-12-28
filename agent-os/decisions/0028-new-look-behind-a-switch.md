# 0028 The new look is built behind a switch

Status: accepted
Date: 2026-12-28

## Context

The whole app gets a new look, in about 25 PRs. The pilot business works on today's look at the same time, and its fixes must go out any day
from `pre-develop`. On the phone a release is a store build, so a half-built page can't be taken back in a minute.

## Decision

- One setting in both apps, `EXPO_PUBLIC_NEW_LOOK`: `off` (default), `choice` (each person turns it on or off on their device), `on`
- New pages live beside the old ones, in the same feature. The route picks one. Data hooks, rules, words and the API are shared
- It goes to people one whole stage at a time, first as `choice`
- The old pages and the setting are deleted in the last row

## Options not taken

- **Page by page, no switch**: the pilot would see two looks for weeks, and one bad page blocks every fix
- **A long branch**: weeks of merge conflicts, and every fix made twice, also in the rules
- **A switch per business in the database**: a table, an admin page and a read before the first screen, for one pilot business

## Consequences

- Both looks are in the app until the last row: the phone's bundle limit goes up for that time, and the web loads the new pages on demand
- The tests of a page that has two looks run for both
- A fix to an old page's layout may be needed twice. So the time between the first and the last row should be short

After the setting goes back to `off`, a browser that showed the new look paints its page color once more, for the first moment of one load: `look.js` runs before
the setting is read. The app then clears it.
