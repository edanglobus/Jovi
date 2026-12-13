# Shape: Money split domain (B01)

## Scope

The math behind "Close and split" (F4), so B16 and B17 build on tested rules:

- Parts cost goes back first to whoever paid it (tech or business)
- The rest is split by the tech's percent. The tech share is rounded down to a whole cent, so a
  leftover cent goes to the business. The two shares always add up to the job amount
- Percent precedence: job percent, then tech percent, then the business default
- Balance direction: the tech collected the money (cash) -> the tech owes the business its share.
  The business collected it (card on its terminal) -> the business owes the tech its share

## Decisions

- Lives in `modules/ledger/domain/`: business logic stays in the API (AGENTS.md), and the ledger
  module owns the split (architecture.md)
- The rule takes who collected the money (`tech` or `business`), not the payment method. Which
  methods (check, Zelle, Venmo) count as collected by the tech is a product call (needs-edan issue #6)
- Balance change is signed from the tech's side: positive = business owes the tech, negative =
  the tech owes the business. F5 balance is then a plain sum
- Expected bad input returns a `Result` error, never throws (`standards/global/errors.md`)
- Percents are whole numbers 0 to 100. Edan confirmed in #6: no fractions
- Parts cost above the job amount was rejected here (`parts_exceed_amount`). Superseded: Edan
  decided in #6 it is allowed, with the loss shared by percent. Done in B32

## Context

Source: `agent-os/product/reference/v0-acceptance.md` (F4) and `product-spec.md` F4/F5.
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-12.
