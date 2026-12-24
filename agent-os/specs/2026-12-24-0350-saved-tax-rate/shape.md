# Shape: a saved tax rate for the business (B487)

The owner types the same tax rate on every estimate. Settings gets a Tax rate row, and a new estimate starts with it.
Sources: backlog B487; V0 acceptance F16; the B334 spec (`../2026-12-22-2307-estimate-screens`), which left this out.

## Contract (no new route)

The number is the one estimates and invoices hold: `taxBasisPoints`, a whole number from 0 to 10000 (825 is 8.25%),
with the same zod schema.

| Route                                                   | Access            | Change                                                                      |
| ------------------------------------------------------- | ----------------- | --------------------------------------------------------------------------- |
| `getBusinessDetails`, GET `/v1/businesses/{businessId}` | `business.manage` | `business.taxBasisPoints`, optional: left out when none is saved            |
| `updateBusinessDetails`, PATCH, same path               | `business.manage` | body `taxBasisPoints`: a number saves it, null clears it, left out keeps it |

Errors as today: 400 `validation_failed` (path `taxBasisPoints`), 403 `permission_denied`, 404 `not_found`.

## Database

- `identity.businesses.tax_basis_points integer`, null: none saved. Check 0 to 10000, added `not valid` and validated in
  its own file. `audit.columns`: not personal
- `identity.update_business` is made again with two more values, both with a default: `new_tax_basis_points integer
  default null` (null keeps) and `clear_tax_basis_points boolean default false`. The API version still running calls it
  with 11 values and keeps the rate. A direct call with a rate out of range answers `invalid_tax_rate`
- `identity.business_details_json` answers `tax_basis_points`
- Two files after `20261224090100` (open PRs #871 and #877 hold up to there): `20261224100000`, `20261224100100`
- Nothing in `jobs` or `documents` reads the rate, so a changed rate can't reach a saved estimate or invoice

## Settings (web)

- A card "Estimates" with one row, "Tax rate", between Techs and pay and Region, made of the parts the other rows use
- Saved: "8.25%" over "Filled in on new estimates. You can change it on each one." None: "Not set" and Add
- Open: one field for the percent, typed as on an estimate ("8.25" or "8.25%"). Blank clears the rate. 0 is a saved 0%
- Wrong: "Use 0 to 100, like 8.25", the words the estimate form has (`priced.problem.tax`)
- Under the field: "Estimates and invoices you already made stay as they are."

## A new estimate (web)

- "New" is: the job is open and has no estimate. Then the page reads the rate, only for a person with `business.manage`
  (the read's own right), and the Tax field starts with it. Estimates that exist don't ask for it
- **The filled in rate is not typed text**: Save draft stays off and leaving asks nothing until something is typed.
  "Changed" compares with the form as it started, not with an empty one
- `createEstimate` always sends the field's rate, as today. Cleared by hand, it sends 0
- The page waits for the rate, so nobody saves an estimate without tax because a read was slow. A read that fails shows the
  page's own "couldn't load" with Try again. A refusal (403, 404) counts as no rate
- Once the form shows, a failed background read keeps it, and typed text is never changed by a new rate
- The rate starts the form in `@jovi/shared` (`estimateForm`, `estimateFormChanged`, `pricedAmountsChanged`), so the
  phone's estimate (B485) can use the same

## Decided by autopilot (small, easy to change)

- While nothing is typed the Tax field follows a newer rate; the first typed text keeps the rate the form started with
- In Settings only "%" left in the field is blank, so it clears the rate
- Its own card: the rate is not something customers see on a receipt, and not about techs' pay
- The API's default doesn't change: `createEstimate` without a rate is still 0. The rate is filled in where the
  person sees it, never added behind them

## Invoices: not here, and why

There is no new invoice form that asks for a tax rate. "Create invoice" (B562) sends only the business, the API saves a draft,
and the form opens on that draft. Its tax is the approved estimate's, so a rate from this item reaches the invoice that way.
Without an estimate the line is the job's price, and tax on top of it would bill more than the price the customer was told, or
than a done job charged (B335: "must equal what was charged"). Whether a price includes tax is a product question. The
change would also sit in the documents module, which #875 and #877 hold.

## Touches

- `packages/shared/src/contract/identity.ts`, `packages/shared/src/priced-form.ts`, `packages/shared/src/estimate-form.ts`
- `apps/api/openapi.yaml`, `apps/api/src/modules/identity` (business details live here; there is no businesses module)
- `apps/web/src/features/settings`, `apps/web/src/features/estimates`, `apps/web/src/i18n/en.ts`, `apps/web/test`
- `supabase/migrations`, `supabase/tests`; table `identity.businesses`

Not touched: `features/ui` (its `useTypedForm` already takes the start and the compare as functions), `modules/jobs`,
`modules/documents`, `packages/ui`, `apps/mobile`.
