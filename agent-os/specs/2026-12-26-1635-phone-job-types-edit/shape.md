# Shape: Phone job types: name, price, add, stop offering (B582)

Source: backlog B582, left out of B476 by name (`../2026-12-24-0400-phone-business-settings`, "Part 2").
Rules: the web panel, B475 (`../2026-12-23-0018-web-settings-job-types`). Today the phone's Job types
screen (B299) only sets a type's tech share. An owner on the phone can't fix a price or add a type.

Design: `design/v4/onboarding/web-settings-job-type-open.png` says which parts and words; the phone draws
them with the sheet and `@jovi/ui` parts it has. No new look.

## Routes (existing, unchanged; no contract, API or DB change)

| Route                          | Access            | Used for                                      |
| ------------------------------ | ----------------- | --------------------------------------------- |
| `listJobTypes`                 | `signed_in`       | saved name and prices; read again after a 404 |
| `listJobTypePercents`          | `team.manage`     | the rows and their share                      |
| `addJobType` (Idempotency-Key) | `business.manage` | Add job type                                  |
| `editJobType`                  | `business.manage` | only the changed name or prices               |
| `archiveJobType`               | `business.manage` | Stop offering                                 |
| `setJobTypePercent`            | `team.manage`     | the share, after the name and prices          |

`listMembers` and `getBusinessSplit` stay as B299 reads them.

## Behaviour

1. **Rows** as today. A row opens the sheet. **Add job type** is under the rows, also when there are none
2. **The sheet** (one, grown from `JobTypeShareSheet`): the type's name as title; Name; Usual price from
   and to; the share choices of today; the failure line; Save; Stop offering with "Past jobs keep it."
3. **Save** follows the web: name and prices first, then the share on the id that came back. Only changes
   are sent. Nothing changed: it closes and sends nothing
4. **Stop offering** asks in `Dialog` first. Keep it is the main button, Stop offering the red one
5. **After a write**, also one that may have worked: the list, New job's held types (`["jobTypes", id]`)
   and Get started (`["getStarted", id]`) are read again

## What moves to `@jovi/shared`

New `packages/shared/src/job-type-rules.ts` (checks) and `job-type-save.ts` (save), from the web's
`features/ui/job-type.ts`, `job-type-save.ts` and `linesOf`, `typedOf` of `features/settings/job-types.ts`:

- Checks: `nameLine`, `priceLine`, `percentOfText`, `priceText`, `percentText`, `linesOf`, `typedOf`
- Save: `saveJobType`, `stopOffering`, `isJobTypeChanged`, `NOTHING_UNSURE`, the types, `ADDED_ICON`,
  `ADDED_MINUTES`

Shared code has no words: it answers short codes (`nameMissing`, `nameTaken`, `changed`, `shareUnsure`...).
Each app gives a code its own text key, typed by the code type, so a missing one fails typecheck: a
`Record` on the web, `businessSettings.jobType.<code>` on the phone. The web's texts and behaviour stay the same; setup (B322) uses the same functions.

## The "lost" fix

`job-type-save.ts:88` calls every answer with no status lost. A call that never left the app (`isUnsent`,
or the client's own `validation_failed`) can't have worked. `mayBeSaved` becomes `mayHaveWorked`, and
"lost" is `mayHaveWorked` without a 5xx status. An unsent call then says it didn't save, and the next Save
doesn't resend it as unsure. A 5xx still counts as unsure and still says "That didn't save".

## Defaults (small, reversible, autopilot)

- **One sheet, one Save** in place of the share-only sheet, as on the web
- **The share keeps the phone's words and stepper** ("Each tech's own share", "Custom for this job type"),
  so a percent is never typed on the phone
- **Save is always on** and closes when nothing changed, as on the web. This replaces B299's "Save share is
  off" and its three outcome texts; those tests are rewritten from this spec, not dropped
- **Row prices**: "$150–$250" stays; one-sided prices, now possible to type here, read "From $120" and
  "Up to $250", equal ones "$120". No price: the share part only
- **A refused list** (403, 404) closes the sheet and drops New job's held types of that business
- **An old name with a tab**, not touched, is not sent (both apps): cleaned on both sides before comparing
- **Someone else signed in** during a save: the phone's client sends whoever is signed in now, so
  `saveJobType` asks `isSamePerson` before a second call and stops. The web's client does this itself
- **While a save is on its way** the share choices, − and + are off too, as the fields are
- **Closing** the sheet drops what was typed, as Cancel does on the web; not while a save is on its way
- **Without `business.manage`** (only `team.manage`): the sheet has the share and Save, no Name, prices,
  Stop offering or Add. Display only: the API decides
- **Added types** get icon `wrench` and 60 minutes, as on the web

## Size

The phone stays under its size limit of 5,930,000 bytes. The first line here said "under 12 KB on each
platform". That was autopilot's own guess before the build, never Edan's, and it was wrong: it counted
0.7 byte per character of the new source and left out most of the words and the shared save. After the
review fixes: iOS 5,856,112 to 5,876,028 bytes (+19.9 KB), Android 5,859,646 to 5,879,934 (+20.3 KB), about
50 KB under the limit. By the source map: the shared save 6 KB, the sheet's hook 5 KB, the sheet 2 KB;
the rest is mostly words. No `Bundle-size:` line and no change to `bundle-limit.json`.

## Out of scope

- Icon, length, custom fields and order; turning a type back on (no route)
- Phone setup (B473); the logo (B581); a new look for the Job types screen
- Job types for `business.manage` without `team.manage`: B476 hides the row
