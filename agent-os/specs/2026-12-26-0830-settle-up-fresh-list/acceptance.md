# Acceptance: Settle up only from a fresh list (B711)

Sources: `reference/product-spec.md` F5 ("Close week" records the payment), and two lines of `2026-12-25-2330-jobs-to-settle`: "a
phone without signal" and "an open Settle up". "Old" is offline, or a last read that failed. Each line is tested on both screens,
Money and a tech's balance, unless it names one.

## Old balances

- [ ] Given balances on the screen, when the phone goes offline, then they stay, with "No connection. Saved" and their time, and Try again
- [ ] Given balances on the screen, when they can't be read again, then they stay, with "Couldn't refresh. Saved" and their time, and Try again
- [ ] Given old balances, when the owner presses Settle up or Close week, then no check opens and nothing is sent
- [ ] Given Settle up is open, when the balances get old, then its main button is off, nothing is sent, and Cancel still closes it
- [ ] Given a send that failed, when the balances are old, then Try again in the check is off
- [ ] Given old balances, when they are read again, then the saved line is gone and an open check can send once, with the amount it shows
- [ ] Given a read that fails with an error without a code, then the balances are old, not fresh
- [ ] Given nothing is read yet, when the phone is offline, then the screen shows its offline state as today, with no saved line

## Unchanged

- [ ] Given fresh balances, when the owner confirms, then the settle-up is sent as before, and no saved line shows
- [ ] Given Jobs to settle, when its list gets old, then its lines and buttons are as before (its own tests stay as they are)

## Permissions

- [ ] Given a person without `settlement.manage`, when the balances are old, then the saved line shows and there is no Settle up or Close week
- [ ] Given two businesses, when only one's balances can't be read, then only that one's Settle up is off

## Out of scope

- Hiding names and amounts when the balances read is refused (Jobs to settle does, B566). Here they stay as today, but can't send
- A tech's own balance card (it sends nothing), the web, a queue for settle-ups made offline
