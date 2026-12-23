# Shape: web Settings, Job types (B475)

Part of `../2026-12-22-2340-setup-and-business-settings` (approved by Edan). Pictures:
`design/v4/onboarding/web-settings-job-types.png` and `web-settings-job-type-open.png`.

A new tab, `/settings/job-types`, between Business and My account: a table of the job types on offer, and
one of them in the shared `Drawer` of `@jovi/ui/web` (B374). The business is the one the Business tab
shows (`settingsBusiness`).

## Routes used

Every route exists: no API route, contract or table changes.

| Route                 | Used for                                 | Needs             |
| --------------------- | ---------------------------------------- | ----------------- |
| `listJobTypes`        | The rows, in the API's order             | any member        |
| `listJobTypePercents` | Each one's own share                     | `team.manage`     |
| `getBusinessSplit`    | The business default                     | `team.manage`     |
| `addJobType`          | Add, with an Idempotency-Key             | `business.manage` |
| `editJobType`         | Name and prices, only the fields changed | `business.manage` |
| `setJobTypePercent`   | Own share, or null for the default       | `team.manage`     |
| `archiveJobType`      | Stop offering                            | `business.manage` |

## The table

| Column      | Shows                                                                                                      |
| ----------- | ---------------------------------------------------------------------------------------------------------- |
| Job type    | The name                                                                                                   |
| Usual price | "$120 to $250"; one side only: "From $120" or "Up to $250"; both the same: "$120"; none: a link, Add price |
| Tech share  | "25%" over "Own share"; or the default, "35%" over "Business default"                                      |

- `DataTable`; a row opens the panel, Add price opens it with the focus on the price. Under 900 px: cards
- The line under the title is the picture's. With `team.manage`, a line under the table says techs with a
  set share keep it where a row says Business default. The picture leaves this out, but the order at close is
  job, job type, tech, business default (`pickSplitPercent`), so "35%" alone would be wrong for them
- Percents are matched by job type id. One that is missing (failed read, or a list newer than the percents)
  says it couldn't load. It never says Business default

## The panel

Typing, so `modal`: the page is dimmed and a press outside keeps it open. Title: the saved name.

- **Name**; **Usual price** from and to, in dollars, both optional: a guide on New job
- **Tech share**: Business default ("35% now") or Own share, then a whole percent. Own share starts at the saved
  percent, else at the default. Own share says it also counts for techs with a set share; Business default says
  they keep theirs. Both: counts for jobs closed from now on, and a job with its own share keeps it
- **Stop offering this job type**, not in the add panel
- **Save** and **Cancel** in the footer, always shown, as drawn. Nothing changed: Save sends nothing and
  closes. While a save is on its way the panel can't be closed and its fields are read-only

### Save

1. `editJobType` with only the changed name and prices. When jobs use the type the answer has a **new id**
   (the old version is archived; its jobs keep the old name and price)
2. `setJobTypePercent` on the **answered** id, only when the share changed. The edit copies the percent to a new
   version, so an unchanged one is not sent

If step 2 fails, the panel stays open on the new id, says the rest was saved and the share was not, and Save
sends only the share. After every save all reads are asked again (`invalidateQueries()`, as in B474), so New
job and Today are right.

`editJobType` has no key. A lost answer and a second Save can hit the old id: 404. Then the list is read again and
the live type with the same `key` (it stays the same over versions) is looked at: with the typed name and prices, it
was saved, go on; with those of an earlier lost try, send the typed ones to its id; else say it changed or is no
longer offered, keep the text and turn Save off (it could only repeat the 404).

**Only a 4xx says nothing was saved.** After no answer, one that can't be read, or a 5xx, the name and prices or the
share are unsure: the next Save sends them even when they look unchanged, until the API says yes. An unsure share is
not shown from memory either, only once read again. With no answer the panel says it may have been saved.

### Add

The same panel, empty, titled "Add job type", on Business default. `addJobType` sends name, prices, and the icon
(`wrench`) and length (60 minutes) setup uses; then an own share goes by `setJobTypePercent`. It comes last in the table.

**One Idempotency-Key per add**: made when the panel opens, the same for every try.

- Refused (name taken, 200 types): nothing was saved and the key is free, so a changed name goes with the same key
- Lost answer, same text: the API answers the saved one. No second job type
- Lost answer, then changed text: 409 `idempotency_key_reused` means the first try was saved. The list is read again,
  the panel says so and points to the list, and Save is off
- Saved, but the share failed: from then on the panel edits that job type and only the share is sent

## Stop offering

A `Dialog` (`alertdialog`) asks first: "Stop offering Water heater?", Stop offering and Keep it. It says:

- New jobs can't use it
- **Open jobs go on**: they keep its name, price range and custom fields, can be edited and closed, and close with its
  own share if it has one, else the usual order. Past jobs, reports and settle-ups don't change
- There is no way to turn it back on. To offer it again, add it again. With custom fields (`fields` not empty) it also
  says those don't come back

Typed changes are not saved by it. It fails: the dialog stays and says so. 404: the list is read again; the type is
gone, the panel closes; it is still there (someone edited it), the dialog closes and the panel says it changed.

## Get started

The first step opens `/settings/job-types` in place of `/setup/job-types?businessId=`, whose Continue leads on to
the invite step. Only when Settings shows the card's business (`viewAllBusiness` with `business.manage`), as
Close a job and Settle up do; else the step has no button.

The API decides what is done (B329) and that stays: any saved change here (name, price, share, add, stop) counts, and
so does the default share on Business. Opening the tab, or Save with nothing changed, writes nothing and does not
count (#625). Continue in setup counting with no change is B471.

## The other job types screen

`/setup/job-types` (B285) stays as setup's own step until B322 replaces it. Only the Get started link to it goes.
The checks both need (name, price range, percent text, icon and length of an added one) move from
`setup/job-types-steps.ts` to `features/ui/job-type.ts` with their tests and words (keys `jobType.*`), unchanged;
setup imports them. New job (PR 768) and the job panel (PR 767) are not touched.

## Permissions

- `business.manage`: the tab. Without it the tab is not shown, `/settings/job-types` shows My account as `/settings`
  does, and nothing is read
- No `team.manage` in this business: no Tech share column, line or part of the panel, and none of its three routes is called
- The API decides

## Small choices (Claude's, easy to change)

- The open job type is page state, not in the address
- X, Escape and Cancel drop what was typed, as in the other panels
- No job types: "No job types yet" with Add job type
- The picture's Notifications tab is not built here; the header's look is B348
