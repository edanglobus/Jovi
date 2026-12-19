# Shape: "Job no longer available" follows the "Job changed or canceled" switch (B257)

## Source

- Backlog B257: Edan's decision 2026-12-18 on B219's open question (PR #371): `offer_canceled`
  has no switch of its own; it follows `job_changed` ("Job changed or canceled")
- B219 (`../2026-12-18-1900-cancel-tells-offered/`): made `offer_canceled` its own category with
  its own switch, migration `20261218190100_cancel_tells_offered.sql` (merged, not edited)
- Product spec F17: tech categories, job offers locked on

## Scope

`offer_canceled` stays a notification category: same row text "Job no longer available", same
tap, same push and quiet hours. Only its setting changes: the tech's `job_changed` switch decides
it. The settings list no longer has an `offer_canceled` switch, and no one can save one.

## Database (new migrations `20261218211500`, `20261218211600`; B219's is not edited)

- `messaging.switch_of(category text) returns text`, sql immutable, invoker: the category whose
  switch decides this one (`offer_canceled` -> `job_changed`, others themselves). Granted to
  `service_role` only (CHECK constraints run it as the writing role), like `is_category`
- Old `offer_canceled` rows in `messaging.settings` are deleted (they never decide anything
  now), then check `settings_own_switch` is added `not valid`: a category with its own switch
  only. `20261218211600_validate_settings_own_switch.sql` validates it
- `messaging.record` replaced (copy of `20261215102500`, whole): reads the setting of
  `switch_of(category)`
- `messaging.set_setting` is not changed: the new check refuses `offer_canceled` there too (the
  API refuses it first; the check is the backstop)

## API

- Contract `messaging.ts`: `notificationSwitchOf = { offer_canceled: "job_changed" }`,
  `NotificationSwitch` (categories with their own switch), `notificationSwitches`,
  `notificationSwitchSchema`. `notificationSettingSchema.category` and
  `setNotificationSetting` `{category}` use it, so `PUT /v1/notification-settings/offer_canceled`
  is a 400 `validation_failed` and `GET /v1/notification-settings` lists 12 categories.
  `pnpm contract` updates `openapi.yaml`
- `center.ts` `allSettings` lists `notificationSwitches`

## App

- No screen change: the settings screen lists what the API answers. `settings.ts` and
  `use-notification-settings.ts` types use `NotificationSwitch`. Inbox row and tap for `offer_canceled` are unchanged (B219)

## Decisions (autopilot, small and reversible)

- **Delete old rows** instead of keeping them: a saved `offer_canceled` row would never decide
  anything again, and the CHECK keeps new ones out
- **400, not 409**, for the old switch: the category is not in the route's list any more, like any
  unknown category; `category_locked` stays for `job_offer`

## Out of scope

- Renaming "Job changed or canceled" or the `job_changed` category
- Any other category following another's switch

## Touches

- Folders: `supabase/migrations`, `supabase/tests`, `packages/shared/src/contract` (messaging
  settings), `apps/api/src/modules/messaging`, `apps/api/openapi.yaml`,
  `apps/mobile/src/features/notifications` (types only)
- Tables: `messaging.settings` (rows, check), `messaging.notifications` (function only)
