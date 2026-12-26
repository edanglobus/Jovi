# Acceptance: Insights drops names after every refusal (B691)

Each line becomes one test with the same words. "Refused" is `permission_denied`, `not_found` or `no_business`. "Names
leave" means: the held names, phones and amounts of that business are off the screen, and each card on screen is asked
again once. "Pin" is green before and after. The rule (a refusal drops every held answer of its business) is approved in
`2026-12-24-0730-web-customers-come-back` (B465) and `2026-12-25-1832-web-notices-and-dates` (B605).

## A refused export

- [x] Given Insights shows a name, when the export's job count is refused, then the names leave and no file or queue call is sent
- [x] Given Insights shows a name, when the export's file is refused, then the names leave
- [x] Given Insights shows a name, when queueing a big export is refused, then the names leave
- [x] Given Insights shows a name, when a queued export's poll is refused, then the names leave, the poll is not sent again and the banner says "Export didn't finish" once the month is back
- [x] Given Compare shows its amounts, when its export is refused, then the amounts leave
- [x] Given a refused export, when the cards' next read gets a 500, then no name or amount comes back
- [x] Given a refused export, when the cards are answered again, then they show, "Export failed" shows, and nothing more is asked
- [x] Given a card's first answer is on its way, when the export is refused and that answer then lands, then its names never show, and it is asked again once
- [x] Given Insights shows a name, when Export payroll is refused with any of the three codes, then the names leave and no file is saved
- [x] Pin: given Export payroll fails another way (500), then the names stay and no card is asked again
- [x] Pin: given an export or its poll fails another way (500, `export_too_large`, `too_many_exports`), then the names stay and no card is asked again

## An answer in the same tick as a refusal

- [x] Given a card's first answer lands in the same tick as another read's refusal, just before it, then its names never show, and it is asked again once
- [x] Pin: given the same with the answer just after the refusal, then its names never show, and it is asked again once
- [x] Given a card's first answer lands in the same tick as a refused export count, then its names never show, and it is asked again once
- [x] Given a held card's reload is answered in the same tick as another read's refusal, then its names leave, and nothing is asked in a loop

## Permissions

- [x] Given each of the three refusal codes on the count and on the poll, then the names leave the same way
- [x] Given an export of business A is on its way and B is on screen, when A's export is refused, then B's names stay and B is not asked again, and back on A its old names don't show (Export to Excel and Export payroll)

## Out of scope

- The API, the contract and the export's banners and words
- Held answers outside Insights (Jobs, Customers, the bell): there each read has its own refusal (B566)
- A file that was answered before the refusal: it is already saved
