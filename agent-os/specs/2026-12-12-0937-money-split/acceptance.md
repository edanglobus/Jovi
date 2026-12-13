# Acceptance: Money split domain (B01)

Each line becomes one test with the same words. Tests are written before code.
Source: `reference/v0-acceptance.md` F4 and `reference/product-spec.md` F4.

## Split

- [ ] Given a $200 job with $40 parts paid by the tech and a 35% tech percent, when it is split, then the tech gets $96 and the business gets $104
- [ ] Given a $200 job with $40 parts paid by the business and a 35% tech percent, when it is split, then the tech gets $56 and the business gets $144
- [ ] Given a $200 job with no parts and a 35% tech percent, when it is split, then the tech gets $70 and the business gets $130
- [ ] Given a split that leaves a single cent, when it is split, then the leftover cent goes to the business
- [ ] Given any whole-cent amount, parts and percent, when it is split, then the two shares add up to the job amount
- [ ] Given a $0 job, when it is split, then both shares are $0
- [ ] Given an amount or parts cost that is not whole cents, when it is split, then it fails with `amount_not_cents`
- [ ] Given the largest safe amount, when it is split, then the shares are exact and add up to the job amount
- [ ] Given a negative amount or parts cost, when it is split, then it fails with `amount_negative`
- [ ] Given parts cost above the job amount, when it is split, then it fails with `parts_exceed_amount`
      (superseded by Edan's answer in #6: allowed, loss shared by percent. Done in B32,
      `agent-os/specs/2026-12-13-0400-parts-above-amount`)
- [ ] Given a tech percent below 0, above 100 or not whole, when it is split, then it fails with `percent_invalid`

## Percent precedence

- [ ] Given a job percent, a tech percent and a business default, when the percent is picked, then the job percent wins
- [ ] Given a tech percent and a business default but no job percent, when the percent is picked, then the tech percent wins
- [ ] Given only a business default, when the percent is picked, then the business default is used
- [ ] Given a 0% job percent, a tech percent and a business default, when the percent is picked, then 0% is used

## Balance direction

- [ ] Given the $200 / $40 tech parts / 35% split and the tech collected cash, when the balance change is computed, then the tech owes the business $104
- [ ] Given the same split and the business collected by card, when the balance change is computed, then the business owes the tech $96

## Permissions

- None here: pure rules with no access path. Owner vs tech and business A vs B checks come with
  the close job API (B16) and balances (B17)

## Out of scope

- Writing ledger rows, balances, settlements (B16, B17, B18)
- Mapping payment methods (check, Zelle, Venmo) to who collected (needs-edan #6)
- Fractional percents, parts above the job amount as a valid case (needs-edan #6)
- Flat or tiered split strategies (V1), refunds, canceled jobs (B16: no money moves)
