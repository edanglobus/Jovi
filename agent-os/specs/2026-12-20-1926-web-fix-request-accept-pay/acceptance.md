# Acceptance: web fix request "Accept and pay" (B241)

Sources: Edan #282 (2026-12-18: "Option A: the owner types the new amount in the drawer";
"Reply is left out for now"); `reference/product-spec.md` 8.6 ("Edit amount after close": owner
yes, tech asks for a fix); `reference/v0-acceptance.md` F4 ("An owner change creates a new
correction move"), F5 (ledger append-only), Security (per business); approved design
`money-fix-request-accept-and-pay` (2026-12-20, Figma `222:11034`). Logic in `accept.ts` and
`features/ui/correction.ts` tested in node; components with `renderToString`; the page in
`accept.dom.test.tsx`. Example: Dani's ask on #1043 "Water heater repair", reason `wrong_price`,
note "Customer paid $380 in the end, not $420.", saved $420.00, Dani gets $126.00, business keeps
$234.00; at $380.00 Dani gets $112.00, business keeps $208.00.

## Answer view (design: Money / Fix request / Accept and pay)

- [ ] Given one open ask and the owner holds `job.change_amount_after_close`, when the questions drawer opens, then it shows the answer view: "Question from Dani", "#1043 · Water heater repair · Dec 12, 2026", "Dani asked about this job at 9:40 AM", "Reason" "Wrong price", "“Customer paid $380 in the end, not $420.”", "Customer paid now" "$420.00" and "Dani gets now" "$126.00"
- [ ] Given the answer view, when it shows, then the "Accept and pay" card reads "Type the amount you agree to. The old lines stay.", has a "New amount" box, and the info line "Adds a correction line with Dani's note as the reason, closes the question and tells Dani."
- [ ] Given the answer view, when it shows, then the footer has Cancel and Accept and pay, and no Reply
- [ ] Given "$380.00" is typed, when the preview answers, then the lines read "Dani gets" "$126.00 → $112.00" and "Business keeps" "$234.00 → $208.00", and `previewJobCorrection` was asked with job 1043's id, the business and 38000
- [ ] Given an ask with no note, when the answer view shows, then the note reads "No note"
- [ ] Given an ask whose tech has no name, when the answer view shows, then it names "Removed person" (B283)

## Several asks

- [ ] Given open asks from Naomi and Dani and the owner holds `job.change_amount_after_close`, when the drawer opens, then it shows the B196 list and each ask has an "Accept and pay" button
- [ ] Given that list, when Dani's "Accept and pay" is pressed, then Dani's answer view shows; when its Cancel is pressed, then the list shows again and nothing was sent

## Accept and pay

- [ ] Given no amount, text that is not money, or the saved amount ($420.00), when the answer view shows, then Accept and pay is off
- [ ] Given "$380.00" is typed, when Accept and pay is pressed, then `correctJobAmount` is sent once with job 1043's id, the business, 38000, the reason "Customer paid $380 in the end, not $420." and an `Idempotency-Key`
- [ ] Given an ask with no note and reason `wrong_price`, when accepted, then the reason sent is "Wrong price"
- [ ] Given a note of 500 characters, when accepted, then the reason sent is its first 299 characters, trimmed, then "…" (at most 300)
- [ ] Given the save succeeded, when it answers, then the answer view closes, the open asks, balances and jobs queries read again, and the drawer shows the fresh list (none left: "No open questions")
- [ ] Given a save that failed, when Accept and pay is pressed again with the same amount, then the same `Idempotency-Key` is sent and the typed amount stays; a changed amount gets a new key
- [ ] Given a save answered 409 `illegal_status_change`, 404 or 403, when shown, then the view says "This job can't be corrected now"
- [ ] Given a save answered 409 `parts_above_amount_not_confirmed`, when shown, then the view says "The parts cost more than this amount." and nothing else is sent
- [ ] Given the save is running, when the view shows, then Accept and pay is off (no second send)
- [ ] Given the preview is loading or failed, when the answer view shows, then it shows the loading line, or the error with Try again that asks again

## Money edge cases (the API splits and saves; the page shows its numbers)

- [ ] Given "380", "$380.00" or "1,250.5", when read, then it is 38000, 38000 and 125050 cents; "0" is 0 cents and valid; more than 2 decimals or above the close limit is not valid
- [ ] Given a preview where the tech's share goes below zero (parts above the new amount), when shown, then the line shows the API's negative amount as is

## Jobs drawer unchanged (moved code)

- [ ] Given the jobs feature, when its correction amount, "before → after" words, preview and save calls are compared with `features/ui`, then they are the same functions (B240 tests stay green)

## Permissions (display only; the API decides, 8.6, ADR 0010)

- [ ] Given the owner holds `balance.view_all` but not `job.change_amount_after_close` in the page's business, when the drawer opens, then it is B196's read only list: no Accept and pay, no preview asked
- [ ] Given the page shows business A, when an ask is accepted, then `previewJobCorrection` and `correctJobAmount` name business A by id
- [ ] Given the answer view of business A's ask is open, when the business in view changes to B, then A's answer view and typed amount are gone

## Out of scope

- Reply (Edan #282); changing the tech share here (B260); the parts confirm popup (B267); the
  header subtitle; holding disputed lines (#267); receipts (B170). See `shape.md`
