# Shape: invite dates in the business's zone, and two gaps after a refusal (B603, B605)

Three small web rows, claimed together. B331's web part is not built here: see "Left out". No API, contract, table,
permission, word or look change. Builds on B566 (`2026-12-24-1100-web-no-business`, #905): merge it in before the red tests.

## B603: an invite's dates

Today `inviteDay` (`features/ui/invite.ts`) formats in the browser's zone, so an owner who travels reads another day
than on the phone. The dates: "works until Dec 29", "Invited by email on Dec 14.", "The link works until" and
"The link expired on".

- `inviteDay(at, timeZone)` uses the shared `formatDate` with `show: "monthDay"`, as the phone does
- `useInvite` reads the zone with `useBusinessDay(businessId)` from `features/ui`. Same key as the rest of the web, so
  one read for all; Team and setup get it with no change of their own
- Zone not known yet: the line with dates is empty, everything else shows and works. A wrong day never shows first
- The zone read failed: the browser's zone, as the phone falls back to its own. A failed or refused zone read hides or
  closes nothing
- "7 days left" and expired are moments, not days of a calendar: they stay on the shared rules

## B605: what a refusal drops in Insights

One rule holds (B465): a refusal drops every other answer held of that business. `hooks/use-read.ts` does it with
`resetQueries`. Two gaps:

| Gap               | Today                                                                                                                 | New                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Queued export     | Its poll sits under `["insights", _, businessId]`, so it is reset: "ready" goes back to "Building" and is asked again | Left alone                                 |
| Answer on its way | A first read (nothing held yet) is skipped by the reset, so its answer, made before the refusal, still shows          | That answer is dropped and asked for again |

- **The export** holds a state and a count, no name or amount, and has its own refusal (B566: "Export didn't finish").
  The reset skips the saved export's key
- **The late answer**: `use-read.ts` counts refusals per client and business. A read notes the count when it starts. A good
  answer that finds a higher count is not returned: the same fetch asks again, and the card keeps loading
- **Don't reset reads on their way** that hold nothing. When several cards are refused at the same time, each would
  restart the others without end. A refused read only adds to the count and is held, so the asking ends
- **A replaced reload** runs on. If its old ask is refused after the card's newer ask was answered, that newer answer is
  dropped too. An ask a reset starts holds no data, so no refusal resets it: the asking ends
- **A card that left the screen**: its late answer is forgotten, not held and not asked again
- Counts live beside the query client (a `WeakMap`), so a new session starts clean

**Done in #905, not again here**: a refused poll stops, says "Export didn't finish" and turns Export back on.

## Left out: the web bell's empty panel (B331)

No design exists. `design/web` has the panel open (161:8593) and with an export ready (254:12789);
`design/v4/empty-states` and `design/v4/bax` have notifications only on the phone (424:7099, 413:934). The panel keeps
"No notifications yet". **For Edan**: a web picture, or a yes to the phone's "You hear from us when" list in the panel?

## Touches

`apps/web/src/features/ui` (`invite.ts`, `use-invite.ts`), `apps/web/src/features/insights/hooks` (`use-read.ts`,
`use-export.ts`), tests in `features/team`, `features/setup` and `features/insights`, `apps/web/test`, `apps/web/AGENTS.md`.
No DB tables. `features/team`'s own code stays as it is (issue 914 works there).
