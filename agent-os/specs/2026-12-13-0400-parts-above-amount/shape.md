# Shape: Parts above the job amount (B32)

## Scope

Change the B01 split so parts that cost more than the job are allowed (F4, Edan's answer in #6):

- Parts are still paid back first to whoever paid them
- The loss (parts minus amount) is shared by the tech percent, the same way a profit is
- The tech's part of the loss rounds toward zero, so a leftover cent of loss goes to the business
- The two shares still add up to the job amount. A share can now be below zero

## Decisions

- `splitJob` no longer returns `parts_exceed_amount`. The error code is removed: nothing else
  uses it yet (B16 is not built)
- Rounding stays "the tech share of what is left rounds toward zero": down for a profit, up (toward
  zero) for a loss. Both send the odd cent to the business, as the spec says
- `balanceChange` needs no change: it already works with signed shares
- The "Are you sure?" confirm before closing lives in the close API and screen (B16, B19)

## Context

Source: `reference/v0-acceptance.md` F4 ($40 job, $50 parts line) and `reference/product-spec.md`
F4 (Edan's decisions, issue #6).
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-13.
