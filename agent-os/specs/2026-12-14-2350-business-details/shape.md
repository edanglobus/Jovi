# Shape: Edit business details (B113)

## Scope

The owner reads and changes the business's name, phone and time zone: the details customer
messages and receipts (B126) show. Traces to product-spec F18 and Flows ("setup once: business
details"), the data model (`businesses`: name, phone, time zone) and V0 acceptance (board and
monthly numbers by the business time zone). This slice is the API and database side. No phone
screen: `design/` has the Me row "Business settings" but no mobile screen behind it (never
invent one); the web form comes with B103 (W7, design `web/08-settings-owner-and-dispatcher`).

## Routes

| Method | Path                          | Access            | Errors                                                                                 |
| ------ | ----------------------------- | ----------------- | -------------------------------------------------------------------------------------- |
| GET    | `/v1/businesses/{businessId}` | `business.manage` | 403 `permission_denied`, 404 `not_found`                                               |
| PATCH  | `/v1/businesses/{businessId}` | `business.manage` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 503 `database_busy` |

- `getBusinessDetails` answers 200 `{ business: businessDetails }`
- `updateBusinessDetails` body: any of `name` (trim, 1-80), `phone` (typed any way, saved
  E.164; `null` clears it), `timeZone` (IANA name). At least one field. Answers 200 with the
  whole `{ business: businessDetails }` (PATCH rule)
- `businessDetails` = `id`, `name`, `phone` (E.164 or null), `timeZone`. A new schema next to
  `businessSchema`; `businessSchema` (create and join answers) stays as it is

## Decisions (autopilot, small and reversible)

- **Path param**, not body id: a PATCH of one resource names it in the path (http-contract)
- **Owner only**: `business.manage` for read too. Techs get the business name elsewhere when a
  screen needs it (not here)
- **Not a member, or a removed business**: 404 (the API checks `assertCan`, the database checks
  `can()` again). A member without the key: 403 `permission_denied`
- **Time zone** is checked twice: `isTimeZone` in the contract, `pg_timezone_names` in the
  database (400 `validation_failed`), as `create_business` does. Times stay UTC; only views that
  group by day or month (board, calendar, monthly numbers) move to the new zone, from the next read
- **Phone** is the business's public phone: not unique, not the login phone, no SMS check
- **Same values again**: 200 with the same business, no change (PATCH is safe to retry; no
  `Idempotency-Key`, no money moves)
- **Function** `identity.update_business(business, name, phone, time_zone)`, security definer,
  granted only to `jovi_api` (ADR 0014); `null` for name or time zone means "keep", a separate
  flag clears the phone. The existing `audit` trigger on `identity.businesses` logs the change
  with the owner as actor and masks name and phone (personal fields)

## Out of scope

- See `acceptance.md`
