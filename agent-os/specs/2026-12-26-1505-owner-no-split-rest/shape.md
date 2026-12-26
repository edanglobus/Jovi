# Shape: an owner has no split, the rest (B710), and refused jobs go on the phone (B713)

No route, contract or table change. Rule: `2026-12-25-2300-owner-no-split`. Words: `2026-12-26-0230-owner-no-split-words`.

## B710: words

An owner is `roleKey === "owner"` in that business, from `listMembers`.

| Screen                           | Today                                 | New                                                                                        |
| -------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------ |
| Phone, Owner job, Tech share row | "35% · default", opens the sheet      | "No split, the owner does it", doesn't open                                                |
| Phone, Settings, Tech share      | "new invites and jobs the owner does" | "When an owner does the job, there is no split." always, as on the web                     |
| Phone, a job type's share sheet  | "Edan 35% · Dani 35%"                 | Owners are left out: "Dani 35%"                                                            |
| Web, New job, under the price    | "Tech share 35% (business default)"   | "No split, the owner does it" when Create gives it to an owner                             |
| Help, "How is the money split…"  | doesn't name the owner's case         | Ends with "When an owner does the job, there is no split: all of it goes to the business." |

- **Owner job** uses the web's rule: only a preview of 0% for a job with a tech asks the team. The key is under `ownerJobKey`,
  so every reload of the job reads it again
- **New job** asks the team only when "Me" or one tech is picked, and only with `team.manage`. "All free techs" and
  "Decide later" keep today's line: nobody has the job yet
- **Reuse**: `mayBeOwners` and `isOwners` move from web `jobs/share.ts` to `@jovi/shared`; both apps use them.
  `ownerFollows` of `shareFacts` goes, nothing reads it any more

Already right, so not here: the phone's close page, preview and closed job (B641, B522); web job, Team, Settings, Insights (B690).

## B713: a refused job leaves the screen

TanStack Query keeps the last answer under an error, so after a 403 or 404 Owner job and Past job still show the
customer, the price and Assign. Checking the error is not enough: the next 500 would bring them back.

- The pattern of Jobs to settle: `refusedOf(answer) ?? valueOrThrow(answer)`, so the refusal replaces the held data
- **Owner job**: the job read and the tech share read. Either one refused shows the card, as on a first open today
- **Past job**: the job read shows the card. The money read has the same access but its own answer, so a refusal
  there takes its own card's amounts away. The close photo already hides on any error
- `monthInsights` is left alone: other screens share its key, and it holds no customer
- Edit job reads through Owner job's hook, so it gets this too

## Defaults

Autopilot default (Edan can change):

- The refused card has today's words, "This job couldn't load" (Past job: its own) and Try again. No new text
- The Tech share sheet closes with a refusal, and when the job goes to an owner. It doesn't open again by itself
- An owner alone in a job type's sheet reads "No techs yet"

## Touches

`apps/mobile/src/features` (owner-job, past-job, business-settings, help test), `apps/web/src/features` (new-job, jobs, settings
tests), `packages/shared/src`, both `src/i18n/en.ts`. No tables.
