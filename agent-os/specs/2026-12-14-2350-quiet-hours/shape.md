# Shape: Quiet hours and unavailable techs (B75)

## Scope

Product spec F17: "Quiet hours (only urgent); unavailable tech gets no offers". API only (the
settings screens come later from approved designs). Two parts:

1. **Quiet hours** (messaging): each person sets a daily window per business. A notification
   recorded inside it still goes to the center, but only an urgent one pushes
2. **Availability** (dispatch): a tech turns new offers off in a business. Offers to everyone
   skip them; picking them by name is refused

## Routes

| Method | Path               | Access       | Errors                                   |
| ------ | ------------------ | ------------ | ---------------------------------------- |
| GET    | `/v1/quiet-hours`  | `signed_in`  | 400 `validation_failed`, 404 `not_found` |
| PUT    | `/v1/quiet-hours`  | `signed_in`  | 400 `validation_failed`, 404 `not_found` |
| GET    | `/v1/availability` | `job.accept` | 400 `validation_failed`, 404 `not_found` |
| PUT    | `/v1/availability` | `job.accept` | 400 `validation_failed`, 404 `not_found` |

- `getQuietHours`: query `businessId`. Answer `{ quietHours: { start, end } | null }`, times
  `HH:MM` 24 h in the business time zone. The caller's own record: `signed_in` plus
  `assertMember` (404 when not a member), like notification settings (`http-contract.md`)
- `setQuietHours`: body `businessId`, `quietHours` (`{ start, end }` or null to clear). Same
  answer. 400 when a time is not `HH:MM` or `end` equals `start`
- `getAvailability`: query `businessId`. Answer `{ availability: { available } }`; no record =
  available
- `setAvailability`: body `businessId`, `available`. Same answer
- 400 `validation_failed` on every route comes from the platform when `businessId` is not a
  UUID or the body does not match (the contract lists it on all four)
- `sendOffers` (existing): a picked tech who is unavailable is 400 `validation_failed`
  (`techIds.<n>`, "Not available for offers"); everyone unavailable is the existing 409
  `no_techs`. Only the `when` texts change in `openapi.yaml`

Contract: `defineRoute` objects are in `contract/messaging.ts` and `contract/dispatch.ts`,
exported from `@jovi/shared`. They join `messagingRoutes` / `dispatchRoutes` in the build phase
with their handlers (a route with no handler fails the drift test), so `pnpm contract` adds them
to `openapi.yaml` then.

## Decisions (autopilot, small and reversible)

- **Urgent** = the notification is about a job whose Urgent toggle (F1) is on. A notification not
  about a job is never urgent. The rule lives in one SQL function, so it can change in one place
- **Quiet means no push, not no record**: the row is written (F17 acceptance: every notification
  sent shows in the center) and the sender answers it with `push: false`; `pushAll` skips it.
  No catch-up push when the window ends
- **Job offers too**: a non-urgent `job_offer` inside quiet hours is written but not pushed. The
  category stays locked on (quiet hours are not turning it off)
- **Per person per business**, like category settings, in the business time zone
  (`identity.businesses.time_zone`). Start is in the window, end is not; `end` before `start`
  crosses midnight (22:00-07:00). Decided when the row is recorded. Default: none
- **Unavailable** = a switch per tech per business, default available (no row). It stops new
  offers only: open offers stay and can still be accepted; direct assign is not an offer and is
  unchanged. V1 working hours and time off (product spec F11) will feed the same check
- **Who decides**: the database. `dispatch.send_offers` drops unavailable techs from "everyone"
  and refuses picked ones; messaging computes `push` in the same transaction as the write

## Build notes

- Tables: `messaging.quiet_hours` (`business_id`, `user_id`, `starts`, `ends` as `time`, both
  null or both set, start <> end, one row per person per business) and `dispatch.availability`
  (`business_id`, `tech_id`, `available`, one row per tech per business). RLS: read own rows
  only, no direct writes; `audit.capture_change` on both, nothing personal
- The window check is a pure immutable function (`messaging.in_quiet_hours(starts, ends, local)`)
  so pgTAP tests the edges without a clock; the job's urgent flag comes through a jobs door SQL
  function (granted to no one), never a read of `jobs.jobs` from messaging
- Senders (`notify_offers`, `alert_unanswered_offers`, `remind_scheduled_jobs`) add `push` to
  each new row; `SavedNotification` gets `push: boolean`. The center answer is unchanged
- New pgTAP file `supabase/tests/quiet_hours.sql` (open PR #167 edits `notifications.sql`)
- Do not edit `apps/api/src/modules/jobs` (open PR #143)

## Out of scope

- The settings screens (quiet hours, availability) and the owner seeing who is unavailable on the
  board or in the send picker: later, from approved designs
- Quiet hours default for new people (open product question in `design/workflow/README.md`)
- Pushing held notifications when quiet hours end
- Withdrawing open offers when a tech goes unavailable; refusing direct assign to them
- One switch for all businesses (design question "Does time off block offers for all
  businesses?"); working hours and time off (V1)
- iOS time-sensitive delivery for urgent pushes (B73); senders of the other categories (B72)
