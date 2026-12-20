# Shape: web fix request "Accept and pay" (B241)

## Scope

B196 shows the owner the techs' open fix requests on `/money`, read only. Edan #282
(2026-12-18): "1) Option A: the owner types the new amount in the drawer. 2) Reply is left out
for now." This item adds "Accept and pay" to the questions drawer: the owner types the amount
they agree to, sees the new split, and the correction is made with the API's existing
`correctJobAmount` (B240, B259). **Web only. No API, contract or DB change**: saving a correction
already answers the tech's open ask on that job and tells the tech (`ledger.answer_fix_requests`
trigger, B69 + B197).

Sources: Edan #282; `reference/product-spec.md` 8.6 ("Edit amount after close": owner yes, tech
"no (asks for a fix)"); `reference/v0-acceptance.md` F4 ("A tech cannot change the amount after
close. An owner change creates a new correction move and an audit log row"), F5 (ledger
append-only), Security (per business, ADR 0010).

## Design (approved 2026-12-20)

`design/web/new-job-edit-money-fixes-erase-and-setup-web/money-fix-request-accept-and-pay.png`
(Figma `222:11034`). Drawer "Question from Dani":

- Ask card: "#1043 · Water heater repair · Dec 12", "Dani asked about this job today, 9:40 AM",
  "Reason Wrong price", the quoted note, "Customer paid now $420.00", "Dani gets now $126.00"
- Card "Accept and pay", hint "Type the amount you agree to. The old lines stay.", "New amount"
  box, split "Dani gets $126.00 → $112.00", "Business keeps $234.00 → $208.00", info "Adds a
  correction line with Dani's note as the reason, closes the question and tells Dani."
- Footer: Cancel, Accept and pay. No Reply

## Routes used (existing)

| id                     | method, path                              | access                          |
| ---------------------- | ----------------------------------------- | ------------------------------- |
| `listFixRequests`      | GET `/v1/fix-requests`                    | `balance.view_own` (B196 as is) |
| `previewJobCorrection` | GET `/v1/jobs/{jobId}/correction-preview` | `job.change_amount_after_close` |
| `correctJobAmount`     | POST `/v1/jobs/{jobId}/correct-amount`    | `job.change_amount_after_close` |

## The drawer

1. **Who answers**: the answer view shows only when the page's business (first with
   `balance.view_all`) also gives `job.change_amount_after_close` (from `useBusinesses`). Else
   the drawer is B196's, read only
2. **One ask** in the drawer: the answer view shows at once (the design). **Several asks**: the
   B196 list, each ask with an "Accept and pay" button that opens its answer view; Cancel goes
   back to the list (the drawer has no back arrow)
3. **Answer view**: ask card as the design, with B196's "#1043 · Water heater repair · Dec 12,
   2026" line (ask date, business zone), "<name> asked about this job at 9:40 AM" (ask time,
   business zone), Reason row, the note in quotes ("No note" when null), and "Customer paid now" /
   "<name> gets now" from the preview's `now`. The Accept and pay card as the design: New amount
   box, "before → after" lines from the preview's `after` (250 ms debounce, as B240), info line
4. **Accept and pay** sends `correctJobAmount` with the business, the cents, the reason and one
   `Idempotency-Key` per amount (a retry of the same amount reuses it). On success every
   `moneyKey(businessId)` query and every `["jobs"]` query reads again, and the answer view
   closes: the drawer goes back to the list, whose fresh read no longer has the ask (none left:
   B214's "No open questions")
5. **States**: preview loading / failed with Try again; saving (button off); save failed (amount
   kept, same key on Try again); 409 `illegal_status_change`, 404, 403: "This job can't be
   corrected now"; 409 `parts_above_amount_not_confirmed`: "The parts cost more than this
   amount." with no confirm (B267 adds the confirm popup)

## Decisions (autopilot, small and reversible)

- **Reason sent** = the tech's note, trimmed, as the design says ("with Dani's note as the
  reason"). A note longer than `MAX_CORRECTION_REASON` (300; a note may be 500) is cut to 299
  characters plus "…". No note: the reason chip's words ("Wrong price"). The owner types no
  reason here (the design has no Reason box)
- **"Dec 12"** in the design: the ask has no job date, so the line keeps B196's ask date; the
  "asked" line shows the time only, so the date is not said twice. No "today" (no clock needed)
- **Reuse, moved down**: the correction pieces both drawers need move from `features/jobs` to
  `features/ui/correction.ts` (`readCorrectionPreview`, `saveCorrection`, `correctionCents`,
  the "before → after" words and the save error words), as B263 did for assign. The jobs drawer
  imports them from `features/ui`; its behaviour is unchanged. Money never imports jobs
- **Tech share change** (B260) and the parts confirm (B267) are not in this design: out of scope
- Words in `src/i18n/en.ts` under `money.accept.*`; logic in `money/accept.ts` (plain, tested in
  node); state in `money/hooks/use-accept.ts`; view `components/AcceptAsk.tsx`

## Out of scope

- **Reply** (Edan #282: left out for now)
- **Change the tech share** from this drawer (B260 is the job drawer's)
- **Parts above the new amount confirm** popup (B267, ready): shown as an error here for now
- The header subtitle "Balances, settle-ups and questions from techs" (not asked by B241)
- Holding disputed lines (#267 item 1, undecided); receipts (B170); answered asks history
