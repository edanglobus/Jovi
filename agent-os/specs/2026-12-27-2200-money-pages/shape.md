# Money, balances and settling up

Group 3 of the pass over every page (Edan, 2026-12-27: "All pages and what ever exist in the app"; groups 1 and 2:
2026-12-27-1930-calendar-and-jobs, 2026-12-27-2100-job-pages).

## Frame

- **Who**: an owner with a tech in front of them on settle-up day. A tech who checks what they owe
- **The question**: who gives whom how much, and for which jobs?
- **The one action**: Settle up, in reach of the thumb
- **Must not change**: every amount, who may settle, what is sent, the API

## What we found

| Page                | Problem                                                                                            |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| A tech's balance    | The old look, "Close week" where Money says "Settle up", "+$96.00" under "You owe"                 |
| Money               | "You owe Chris Walker $176.00" broke in the middle of the amount                                   |
| The tech's Money    | Every job took three lines, nothing said that a job can be questioned                              |
| Settle-ups          | The old look. A blue main button for Export, the same direction said twice, job number before type |
| My settle-ups       | "Pick other dates" on a page with no dates to pick                                                 |
| Question a line     | The old look and the old field                                                                     |
| Web, a tech's panel | "Open lines" with a date and a sign: no job number, no reason                                      |

New job and Add job were redone lately and stay.

## Three structures for a balance

1. **A ledger**: every line with a sign. Right for a bookkeeper, not for two people at a van
2. **One card with everything in it**: what we had. The amount and the reason fight for the same place
3. **The answer, then the reason**: one amount, the jobs behind it, one button. Picked: also what is said out loud

## Decisions

- `AmountCard`: the one amount a money page is about, used on six pages
- First names beside an amount; "Dani L." when two techs share one. The whole name stays on their page and for a screen reader
- On a row of Money and beside a button an amount has no ".00". Everywhere else it has
- "The jobs behind it" on phone and web, with the same words for the reason
- Export is a secondary button: nobody opens a settle-up for it first
