# Payment method words, one list (B808)

`packages/shared/src/payment-words.ts` exports `paymentMethodWords`, typed `Record<PaymentMethod, string>`:
Cash, Card, Check, Zelle, Venmo. A new payment method is then a type error in one place. No route, no SQL.

| Copy today (API)                                 | After                                                  |
| ------------------------------------------------ | ------------------------------------------------------ |
| `dispatch` `job-link-close.html.ts` (the choice) | Words from the list, order stays its own               |
| `documents` `invoice-document.ts` (Paid line)    | Uses the list                                          |
| `analytics` `export-jobs.ts` (payment column)    | Uses the list                                          |
| `dispatch` `text.paidBy` ("in cash", "by card")  | Stays: part of a sentence, not a name                  |
| `messaging` `receipt.page.ts` ("Paid in cash")   | Stays: whole sentences, no copy (and #1056 is open)    |
| `en.ts` of web and phone                         | Stays: each app's own words                            |

The three lists have the same five words today, so no visible word changes and none has to win.
Only the order differs: the job link page shows Cash, Card, Zelle, Check, Venmo (its picture),
`paymentMethods` has Check before Zelle. The page keeps its order in its own short list of
methods, never by relying on the key order of the shared one. That list must hold every method: a
type check or a test says so, because today a missing one is a type error.

Standards: `global/reuse.md`, `global/naming.md`, `testing/tdd.md`.
