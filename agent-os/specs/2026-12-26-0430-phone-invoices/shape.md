# Shape: the invoice on the phone (B563)

The owner makes, edits, sends and follows a job's invoice on the phone, by the web's rules. Part 2 of
`../2026-12-23-1930-web-invoice-screens` (B336), with the form of `../2026-12-23-2230-web-create-invoice` (B562).
Design: `design/v4/v0-release/phone-invoice.png` (296:754) for a sent one, `phone-estimate.png` (296:664) for a draft, as the web
did with its own two pictures. **No API or database change**: the routes are the web's.

## Shared (`packages/shared`), moved down from `apps/web/src/features/invoices`

| File                | Holds                                                                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `invoice-rules.ts`  | `HeldInvoice`, `versionsOf`, `withAnswer`, `newerOf`, `fixedBy`, `invoiceActions`, `versionOnPage`, `holdsInvoiceBody`, `pdfSaysPaid`, `whyNoInvoice`, and the short names of refusals. No words |
| `invoice-writes.ts` | `invoiceCalls(api, businessId)`: every read and write. `saveInvoiceOver`: a save that knows a lost answer and never writes over someone else                                                     |

The web keeps its hooks and words and drops its copies. **Its page tests stay as they are and pass**: the proof of the move.

## Phone

- `features/priced` (new): what the estimate and the invoice page share, moved out of `features/estimates`: the items with their
  fields, the totals, the problem words, the leave check, the line about the last press, the customer's email. The estimate page
  does not change, and its tests stay as they are
- `features/invoices` (new), built like `features/estimates`: `invoice-flow.ts` (plain `.ts`: what is typed, the check, one action at a
  time), `invoice-read.ts`, `invoice-view.ts` (words), `screens/InvoiceScreen.tsx`, `components/`. The door requires screens lazily.
  Route `app/invoice/[jobId].tsx`
- `InvoiceCard({ businessId, job })`: under the Estimate card on Owner job, and on Past job. The web's card: number, status, total, a failed or
  waiting email; "Create invoice" with none yet; no card when none can be made

### Page

1. Back with the job's number, "Invoice"
2. Head: "Invoice 1042", its status, the total in large, and "Sent Dec 22, 2026 to sarah@... · due on receipt"; a paid one says the day and
   how first. A draft's head says who it goes to, as on an estimate
3. What the person must know, the web's banners: a failed or waiting email, version 1 still stands, its PDF still says paid
4. Items, Subtotal, Tax, Total in one card
5. Rows: Download PDF, Resend email, Make a new version, Undo paid, See version 1 or 2: those that `invoiceActions` gives
6. A draft: Tax and Note to customer, "Once sent, this invoice can't be changed."
7. Bottom bar: Mark as paid; on a draft Save draft and Send by email; with no invoice Create invoice

Mark as paid, Undo paid and Send by email ask in the shared `Dialog`, which can now hold the "How did the customer pay?" chips.

## Rules (the web's; the full words are in its two specs)

- Totals are the API's: "—" with "Save to see the new total" while what is typed may change them
- Looking makes nothing: the number is used when Create invoice is pressed. The API picks the first lines
- One action at a time; one Idempotency-Key per action, body and `updatedAt` until it is answered
- Send saves first. A done job starts with the way it was paid at its close; the job is read again right before the send
- Saves and sends carry the `updatedAt` the person saw. Someone else's change keeps the typed text until Show the saved one
- A refusal reads all again and says why in one line. A refused read is the answer `null`, never an error. `gcTime` 0
- The PDF link is asked at each press, never kept, put in a route or logged. The file goes to the share sheet through `shareDeviceNow()`, which
  removes it after (B489)

## What differs from the web

- **Offline**: known from a call that failed. "No internet. No change was confirmed", Try again with the same key. No queue: money must
  not move hours later
- **History** (made, sent, paid with times), From and Bill to are not on the phone: the picture has none of them. The days that matter are
  in the head
- The "..." of the picture has nothing to hold: every action is a row or a button, as on the estimate

## Decided by autopilot (small, easy to change)

- The size limit goes up by 80,000 bytes. Looked for a cut of 40 KB first: zod's JSON schema code (about 22 KB) and the text
  parsers of react-native-svg (about 27 KB) are the only parts left that nothing here calls, and leaving them out breaks
  public calls of both packages without a word. The rest is login code or Expo's own
- The page is for `job.close` with `job.view_all`, as on the web. A tech has no way in yet: their job page is `features/tech-job`, which
  this PR leaves alone, and the rules tell an erased customer by the address a tech never sees
- See version 1 is a row, though not drawn: without it nobody could mark a sent version paid, or email it again, under a new draft
- A canceled job has no page on the phone, so no card. Its unpaid invoice comes with B589's Unpaid list

## Touches

`packages/shared/src` (`invoice-rules.ts`, `invoice-writes.ts`, `index.ts`), `packages/ui/src/components` (`Dialog`, `HeadCard`),
`apps/web/src/features/invoices` (imports), `apps/mobile/src/features/invoices` and `features/priced` (new), `features/estimates` (moved parts),
`features/owner-job` and `features/past-job` (the card), `apps/mobile/src/app`, `src/i18n/en.ts`, `apps/mobile/test`. Tables: none.
