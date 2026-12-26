# Shape: Insights drops names after every refusal (B691)

Follow-up of B605 (#917), from its security review. No API, contract, table, permission, word or look change.

| Gap                                                             | Today                                                                                                                          | New                                        |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Export's count, file, queue or poll, or Export payroll, refused | Runs outside `useRead`, so only the export's banner knows; the names stay on screen                                            | Drops the cards as a refused read does     |
| Answer in the same tick as a refusal                            | `readOrDrop` checks the count of refusals, then TanStack Query saves the answer a few steps later; a refusal between is missed | The answer is dropped and asked again once |

- **One door**: `use-read.ts` gives one function that counts a refusal of a business and drops its held answers.
  `readOrDrop` uses it, and `orDrop` beside it wraps every export call (`use-export.ts`, `use-tech-pay.ts`). No second list of codes: `isGoneCode`
- **Which business**: the one the export was sent for (`body.businessId`, `saved.businessId`, `ask.businessId`), never the page's
- **Which client**: the one the export started on, so a late refusal of an ended session touches nothing new
- **The export itself stays** (`EXPORT_READ` is skipped, runs are in the mutation cache). While the month is asked again
  there is nothing to export, so the banner can be away until the month is back
- **Same tick**: a reset skips a query with no data, and an answer already returned by its `queryFn` can still be saved
  after it. So the check must also hold when the answer is saved, not only when it lands. Hiding it is not enough: it
  must be asked again, once
- **No loop**: only a person's press or the poll sends an export, and a refused poll stops. Cards asked again hold nothing,
  so B605's rule still ends the asking
- **How**: a checked answer is marked until it is saved. A refusal in between drops it right after the save, before the
  page draws it. An answer just after another read's refusal was already dropped (B605): that line is a pin
- **Known, as before**: the cards under the month are off until it is back. When the month and those cards answer
  together after a refusal, the cards are old by the time they are on, so they are asked once more (Unpaid and
  Estimates, Customers who come back, Call again). Same before this change; it ends by itself and shows no old name

**Autopilot default (Edan can change)**: any refusal of an export drops the names, also `not_found` for one export only,
because the code can't say why. If the access is still there, the cards load again after a short gray state.

## Touches

`apps/web/src/features/insights/hooks/use-read.ts`, `apps/web/src/features/insights/hooks/use-export.ts`,
`apps/web/src/features/insights/hooks/use-tech-pay.ts`, tests in
`apps/web/src/features/insights`, `apps/web/AGENTS.md` (the Insights line of `query-client.ts`). No tables.
