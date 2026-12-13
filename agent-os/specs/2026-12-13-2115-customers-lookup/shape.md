# Shape: Customers lookup (B09)

## Scope

F1 and F8: when the owner types a phone in the create-job sheet, an existing customer fills name
and last address and shows the past job count. This slice adds the customers module (database and
API). Create job (B10) saves the customer through `customers.save_for_job`; the screen is B12.

## Routes

| Method | Path                   | Access          | Errors                                                            |
| ------ | ---------------------- | --------------- | ----------------------------------------------------------------- |
| POST   | `/v1/customers/lookup` | `customer.view` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` |

- Body: `businessId` (ADR 0010), `phone` (typed any way, matched as E.164). Answer 200:
  `customer` (`id`, `businessId`, `phone`, `name`, `pastJobCount`, `lastAddress`) or `null`
- `customer.view` (8.6: "See customer details beyond own active job"): the owner has it, a tech
  does not. A tech sees a customer only on their own active job (B13/B25)

## Decisions (autopilot, small and reversible)

- **POST with a body, not GET with a query**: the phone is personal data and stays out of URLs, so
  hosting access logs never hold it (same reason as the invite token in B08)
- **No customer is 200 with `customer: null`**, not 404: a new phone is the normal case while
  typing, and 404 stays for "not in this business"
- **Counters on the customer row**: `job_count` and `last_address` live on `customers.customers`
  and change only through `customers.save_for_job`, which create job (B10) calls once per job in
  its transaction. The lookup stays one indexed read (F10: under one second), and the customers
  module owns its data (no read of `jobs` from here)
- **`customers.save_for_job`** finds or adds the customer by E.164 phone in the business, keeps
  the old name when none is given, sets the last address and adds one to the job count. Needs
  `job.create`. A job counts when it is saved, canceled ones too (no product line says otherwise;
  revisit with analytics). It counts on every call, so B10 must call it once, in the same
  transaction as the job insert, so a retried create job counts once. Not granted to the API role: only definer functions (create job) call it
- **One live customer per phone per business** (unique index). The phone check is E.164 in the
  table, and the API normalizes before it calls, so "(555) 123-4567" and "5551234567" are one
- **Personal in the audit log** (ADR 0011): `phone`, `name`, `last_address`
- **RLS**: members with `customer.view` read their business's customers. Writes only through the
  definer function

## Out of scope

- See `acceptance.md`
