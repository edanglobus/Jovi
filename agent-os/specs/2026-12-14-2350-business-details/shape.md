# Shape: Edit business details (B113)

## Scope

The owner reads and changes the business's name, phone, address and time zone: the details
customer messages and receipts (B126) show. Traces to product-spec F18 and Flows ("setup once:
business details"), the data model (`businesses`: name, phone, time zone), V0 acceptance (board
and monthly numbers by the business time zone) and, for the address, issue #171's decision
(separate parts: street, unit optional, city, state or region, postal code, country; shown on
receipts and the customer email footer, which CAN-SPAM needs, B125) as the B113 backlog row
says since PR #173. This slice is the API and database side. No phone
screen: `design/` has the Me row "Business settings" but no mobile screen behind it (never
invent one); the web form comes with B103 (W7, design `web/08-settings-owner-and-dispatcher`).

## Routes

| Method | Path                          | Access            | Errors                                                                                 |
| ------ | ----------------------------- | ----------------- | -------------------------------------------------------------------------------------- |
| GET    | `/v1/businesses/{businessId}` | `business.manage` | 403 `permission_denied`, 404 `not_found`                                               |
| PATCH  | `/v1/businesses/{businessId}` | `business.manage` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 503 `database_busy` |

- `getBusinessDetails` answers 200 `{ business: businessDetails }`
- `updateBusinessDetails` body: any of `name` (trim, 1-80), `phone` (typed any way, saved
  E.164; `null` clears it), `address` (`businessAddressInput`, or `null` to clear it),
  `timeZone` (IANA name). At least one field. Answers 200 with the
  whole `{ business: businessDetails }` (PATCH rule)
- `businessDetails` = `id`, `name`, `phone` (E.164 or null), `address` (`businessAddress` or
  null), `timeZone`.
- `businessAddress` = `street` (1-200), `unit` (1-50 or null), `city` (1-100), `region` (state
  or region, 1-100), `postalCode` (ZIP or postal code, 1-20), `country` (ISO 3166-1 two capital
  letters, "US"). Parts are trimmed; a blank unit is saved as null. A new schema next to
  `businessSchema`; `businessSchema` (create and join answers) stays as it is

## Decisions (autopilot, small and reversible)

- **Address** (issue #171): six nullable columns on `identity.businesses` (`address_street`,
  `address_unit`, `address_city`, `address_region`, `address_postal_code`, `address_country`),
  all set or all null except the unit (a table check). The PATCH sends the whole address or
  `null`, never one part: no half address can be saved. Personal in `audit.columns` (ADR 0011
  lists addresses; the business's name and phone are personal too, an owner-operator's address
  may be their home). `region` and `postalCode`, not "state" and "ZIP", so a non-US address fits;
  the app labels them State and ZIP for the US pilot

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
- **Functions** `identity.business_details(business)` and `identity.update_business(business,
  name, phone, clear_phone, time_zone, address, clear_address)`, security definer, granted only
  to `jovi_api` (ADR 0014); `null` for name, phone, time zone or address means "keep", a flag
  clears the phone or the address. The update checks name (blank after trim or over 80:
  `invalid_name`) and address parts (`invalid_address`) itself, so a direct caller gets an
  outcome, not a raw check error; the API maps both to 400 `validation_failed`. The existing `audit` trigger on `identity.businesses` logs the change
  with the owner as actor and masks name and phone (personal fields)

## Out of scope

- See `acceptance.md`
