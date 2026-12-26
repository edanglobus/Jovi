# Shape: screens say an owner has no split (B690)

Since B641 (#940) a job an owner does has no split: all goes to the business, whatever percent is set. Some screens
still show, or let the owner set, a percent that no close uses. This changes words only.

## Who is an owner

The API's rule is the role `owner` in that business (`tech_owns`). `listMembers` already answers `roleKey`, so the
screens use `roleKey === "owner"`, not `manages`. No API or contract change.

| Screen                      | Today                 | New                                              | Knows it from                                |
| --------------------------- | --------------------- | ------------------------------------------------ | -------------------------------------------- |
| Web, open job, Tech share   | "0%" and Change       | "No split, the owner does it"                    | percent 0 in the preview, then `listMembers` |
| Web, Team, Share            | "—"                   | "No split"                                       | the row's `roleKey`                          |
| Web, Settings, Tech share   | "jobs the owner does" | "When an owner does the job, there is no split." | always true, so always shown                 |
| Phone, Insights of one tech | "December, 35% share" | "December, no split (owner)"                     | the `listMembers` read it makes for Call     |
| Web, Insights of one tech   | "35% share, only ..." | "No split (owner), only ..."                     | the `listMembers` read it makes for Call     |

- **Job's share**: the preview answers 0% for an owner and for a tech set to 0%, so only a 0% asks the team, and asks
  who `techId` is. Other jobs make no extra read. Its key is under `["jobs"]`, so a reload of the jobs reads it again
- **Not known yet**: Insights leaves the percent out until the team is read, so a wrong one never shows first

## Choices

Autopilot default (Edan can change):

- The words in the table. "No split" is what the close already says
- No Change on an owner's job: a percent there does nothing. It is back when a tech gets the job, and a saved one is kept
- Insights says "No split" also for a month with jobs closed before B641: the percent is what counts now

## Touches

`apps/web/src/features` (jobs, team, settings, insights), `apps/mobile/src/features/insights`, both `src/i18n/en.ts`.
No tables. Web insights waits for #946, which holds its hooks.
