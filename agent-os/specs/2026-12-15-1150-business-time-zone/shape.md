# Shape: Business time zone readable by every member (B164)

## Scope

Product spec "Data and ops": time is UTC, shown in the business time zone. Today only owners can
read it outside the board and calendar (`getBusinessDetails` needs `business.manage`; board and
calendar need `job.view_all`), so the customer card (B25) shows a tech's job dates in the
phone's zone. This item adds one small member route that answers the business time zone, and
points the customer card hook at it for every member.

## Route

| Method | Path                                    | Access      | Errors            |
| ------ | --------------------------------------- | ----------- | ----------------- |
| GET    | `/v1/businesses/{businessId}/time-zone` | `signed_in` | 404 `not_found`   |

- `getBusinessTimeZone` (contract `packages/shared/src/contract/identity.ts`) answers 200
  `{ timeZone }` (IANA name)
- Handler: `assertMember(caller, businessId)` (404 before the database, like `listJobTypes`),
  then the database checks again live: not an active member (disabled after the token was
  made), or the business removed, answers 404 `not_found`

## Database

Migration `20261215115100_business_time_zone_for_members.sql`: `identity.member_time_zone(business
uuid) returns text`, security definer, `search_path = ''`: the business's `time_zone` when it is
one of `platform.my_business_ids()` (active membership, live business), else null. Execute only
for `jovi_api`. Same rule as `analytics.business_time_zone` (B27), in identity's own schema so
the identity module needs no other module's function. Read only: no table, column or RLS change.

## Code

- API: `apps/api/src/modules/identity`: repo method (`adapters/db/business-details.repo.ts`),
  use case (`application/business-details.ts`), handler in `adapters/http/business-details.routes.ts`,
  wired in `index.ts`; route joins `identityRoutes`, `pnpm contract` updates `openapi.yaml`
- Phone: `apps/mobile/src/features/customers/hooks/use-customer.ts` reads `getBusinessTimeZone`
  for every member instead of `getBusinessDetails` for owners only. The zone choice moves to a
  pure helper in `customers.ts` (`cardTimeZone`): the business zone, else the phone's zone while
  it loads or fails, else UTC. No screen change

## Decisions (autopilot, small and reversible)

- **A member route, not token claims**: a claim would stay stale until the token refreshes after
  the owner changes the zone, and needs a change to the auth hook every session uses. A route
  reads it live and is one read function
- **A small own route, not a field on an existing answer**: `/v1/me` does not exist; adding the
  zone to the job types answer is the open question of issue #168 (New job for people without
  `job.view_all`), which this item does not decide. New job keeps reading the board
- **Answer only `timeZone`**: what the phone needs; more business fields for members (name,
  phone) can join later without breaking it

## Out of scope

- New job's time zone source for roles without `job.view_all` (issue #168, Edan)
- Other phone screens that still use the phone's zone (offers, inbox, money lines, owner
  calendars): follow-up row "Phone dates in the business time zone on offers, inbox and money
  lines (from B164)"
- Time zone in token claims
