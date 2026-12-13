# Acceptance: Parts above the job amount (B32)

Each line becomes one test with the same words. Tests are written before code.
Source: `reference/v0-acceptance.md` F4 and `reference/product-spec.md` F4 (issue #6).

## Split

- [ ] Given a $40 job with $50 parts paid by the tech and a 35% tech percent, when it is split, then the tech gets $46.50 and the business gets -$6.50
- [ ] Given a $40 job with $50 parts paid by the business and a 35% tech percent, when it is split, then the tech gets -$3.50 and the business gets $43.50
- [ ] Given a loss whose tech part is not whole cents, when it is split, then the tech part rounds toward zero and the leftover cent of loss goes to the business
- [ ] Given any whole-cent amount and parts above it, when it is split, then the two shares add up to the job amount
- [ ] Given parts above the job amount and the largest safe parts cost, when it is split, then the shares are exact and add up to the job amount

## Balance direction

- [ ] Given the $40 / $50 tech parts / 35% split and the tech collected cash, when the balance change is computed, then the business owes the tech $6.50
- [ ] Given the same split and the business collected by card, when the balance change is computed, then the business owes the tech $46.50

## Permissions

- None here: pure rules with no access path (same as B01)

## Out of scope

- The "Are you sure? The parts cost more than the job." confirm before closing (B16 API, B19 screen)
- Writing ledger rows (B16, B17)
