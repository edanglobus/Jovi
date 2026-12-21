# Shape: Settle-up day (B195)

## Scope

The owner picks the business's settle-up weekday, Friday by default. It is only shown: History
says when this week's settle-up closes, and Business settings (phone) and Business details (web)
show it next to the picker. Closing a week stays manual (`closeSettlement` unchanged). A new day
moves the next close date only; past settle-ups stay as they are.

Source: Edan's answer on issue #286 (2026-12-18): "The owner picks a settle-up weekday in
business settings, Friday by default. It is only shown; closing the week stays manual."
Product-spec F5 (closing a period writes a settlement, by hand). Designs approved 2026-12-21:
`design/mobile/new-business-logo-settle-up-day-and-close-photo` (rows "Business settings /
Settle-up day / Sheet" `268:9263`, "History / Settle-up day" `268:9419`) and
`design/web/new-business-logo-settle-up-day-and-close-photo-web` (Business details, Settle-up day
card and day list, `269:13036`, `269:13232`). The B148 logo rows of those designs are another item.

## Routes (all changed, none new)

| Method | Path                                    | Access            | Errors                                         |
| ------ | --------------------------------------- | ----------------- | ---------------------------------------------- |
| GET    | `/v1/businesses/{businessId}`           | `business.manage` | as today                                       |
| PATCH  | `/v1/businesses/{businessId}`           | `business.manage` | as today; 400 `validation_failed` for a bad day |
| GET    | `/v1/history/months?businessId=`        | `signed_in`       | as today                                       |

Contract (written in `packages/shared/src/contract/identity.ts`, exported from `@jovi/shared`):

- `DEFAULT_SETTLE_UP_WEEKDAY = 5` (Friday), `settleUpWeekdaySchema` = int 0 (Sunday) to 6
  (Saturday), the same numbering as search `weekdays` (`WEEKDAYS`)
- `settleUpDaySchema` = `{ weekday, nextOn }`; `nextOn` is `yyyy-mm-dd` in the business time
  zone: today when today is the weekday, else the next such day
- `updateBusinessDetails` body gains `settleUpWeekday` (optional; counts for "send at least one
  field"). Written now
- **Red step adds** (not written in the spec commit: a required answer field breaks the API and
  app types until the build): `businessDetailsSchema.settleUp: settleUpDaySchema` (GET and PATCH
  answers) and `listHistoryMonths` answer `settleUp: settleUpDaySchema` (owner and tech alike)

## Decisions (autopilot, small and reversible)

- **Database**: additive migration: `identity.businesses.settle_up_weekday smallint not null
  default 5 check (settle_up_weekday between 0 and 6)`; an `audit.columns` row (not personal);
  drop and recreate `identity.update_business` with `new_settle_up_weekday smallint` (null: kept)
  and `identity.business_details_json` with `settle_up_weekday`; `analytics.history_months`
  answers `settle_up_weekday` next to `time_zone`. Same day again changes nothing (no audit row)
- **The API decides the date**: one pure function in `@jovi/shared`
  (`nextSettleUpOn(weekday, now, timeZone)`) used by the API for `nextOn`, and by the phone and
  web pickers only for the preview of a day not saved yet ("This week closes ..." changes as the
  owner taps). After Save the screens show the API's `nextOn`
- **"Today counts"**: on the settle-up day itself, `nextOn` is today (the owner may close it
  later that day); it moves on at midnight in the business zone
- **Phone entry**: there is no phone Business settings screen yet (only the Me tab's Job types
  row, B299). Smallest: a "Settle-up day" row with the saved day ("Friday") in the same Me card,
  only for someone with `business.manage`; tapping it opens the sheet from the design. A later
  Business settings screen moves the row
- **History banner**: owner (has `business.manage`): "This week's settle-up closes Fri, Dec 25.
  Change the day in Business settings." A tech or dispatcher sees only the first sentence: they
  cannot open Business settings
- **Web**: a Settle-up day card in the Business details drawer, under the Business card (the
  Logo card of B148 goes between them later). Save sends one PATCH with only changed fields
- Weekday lists run Monday to Sunday (design); the API numbers Sunday 0

## Touches

`packages/shared/src/contract/identity.ts`, `packages/shared/src/contract/analytics.ts`,
`apps/api/src/modules/identity`, `apps/api/src/modules/analytics`,
`apps/mobile/src/features/business-settings`, `apps/mobile/src/features/history`,
`apps/mobile/src/app/(tabs)/me.tsx`, `apps/web/src/features/settings`, `apps/*/src/i18n`,
`supabase/migrations`, `supabase/tests`; table `identity.businesses` (column
`settle_up_weekday`), functions `identity.update_business`, `identity.business_details_json`,
`analytics.history_months`.

## Out of scope

See `acceptance.md`.
