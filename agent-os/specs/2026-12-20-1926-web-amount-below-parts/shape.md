# Shape: web amount correction below the parts cost (B267)

Web only, `apps/web/src/features/jobs` (plus the shared `saveCorrection` in `features/ui`). No API, contract, database or migration change: B78
already added `confirmPartsAboveAmount` (default `false`) and the 409 to `correctJobAmount`.

## Pieces (kept apart from the drawer, since B296 and B297 change it next)

- `parts-confirm.ts`: the popup's words (`partsConfirmText(partsCents, amountCents)`), and
  `needsPartsConfirm(code)` (`parts_above_amount_not_confirmed`)
- `components/PartsConfirmDialog.tsx`: `Dialog` (`alertdialog`) "Are you sure?", the body, Cancel
  (ghost) and Save anyway (accent, off while sending). Mounted by `JobDrawer` beside the drawer (inside it, Escape would close the drawer too)
- `hooks/use-correction.ts`: the saved `Save` record gains `confirmed`; a 409 for parts opens the
  popup (`partsConfirm: { parts, amount } | null`) instead of `failed`; `onConfirmParts` sends the
  same record with `confirmed: true`; `onCancelParts` closes it. A changed amount, percent or
  reason makes a new record (new key, `confirmed: false`), as B240 does
- `features/ui/correction.ts` `saveCorrection` (moved down by B241; jobs `api.ts` re-exports it):
  an optional `confirmPartsAboveAmount` sent only when `true`, so the money drawer is unchanged
- `i18n/en.ts`: `jobs.correct.partsTitle` "Are you sure?", `jobs.correct.partsBody` "The parts
  cost more than the job.", `jobs.correct.partsNumbers` "Parts {parts}, new amount {amount}.",
  `jobs.correct.saveAnyway` "Save anyway"

## Decisions (autopilot, reversible)

- Same key on Save anyway: B78 rolls the refused try back with its key claim, so the key is free
  and the confirmed send corrects once. Kept after confirm, so Try again of a lost answer never
  corrects twice
- The popup shows after the API's 409, like the phone close (`close-send.ts`), not from the preview
- Popup words: the close's title and line (F4), then the numbers from the preview and the sent
  amount. The design's "Dani gets $0.00 and the business covers the rest" is left out (see
  acceptance Out of scope)
