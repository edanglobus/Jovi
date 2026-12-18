# Acceptance: Fix requests on web, owner sees open asks (B196)

Sources: `reference/product-spec.md` 8.6 ("Edit amount after close": owner yes, tech "no (asks
for a fix)"; "Balances and settlements": owner yes); `reference/v0-acceptance.md` F4 (a tech
cannot change the amount after close, the owner corrects), Security (per business, ADR 0010).
Design: `design/web/new-money-and-payroll-web/payroll-dispute-drawer.png`. The API decides
which asks show (B69 `listFixRequests`); these lines test what the page asks and shows. Logic in
`questions.ts` tested in node; components with `renderToString`; the page in its dom test.

## Asking

- [ ] Given the money page of a business, when it loads, then `listFixRequests` is asked once with that business, `state` open and 20 a page
- [ ] Given a next page, when Show more is pressed in the questions drawer, then the next cursor is asked and the asks are added below
- [ ] Given the questions drawer opens, when it shows, then the open asks are asked again

## Questions line (design: "1 question from a technician")

- [ ] Given one open ask, when the page shows, then the line under the header reads "1 question from a technician"
- [ ] Given three open asks, when the page shows, then it reads "3 questions from technicians"; with a next page it reads "20+ questions from technicians"
- [ ] Given no open ask, when the page shows, then there is no questions line
- [ ] Given the questions line, when it is pressed, then the questions drawer opens

## Tech rows (design: "Naomi (disputed)")

- [ ] Given Naomi has an open ask and Dani has none, when the table shows, then Naomi's row reads "Naomi (disputed)" and Dani's reads "Dani"
- [ ] Given a disputed row, when it is pressed, then the tech drawer opens with its lines (B102 unchanged)

## Questions drawer (design: Payroll / Dispute / Drawer)

- [ ] Given one ask from Naomi on job 1842 "Drain cleaning" asked 2026-12-09 in America/Chicago with note "I paid $38.42 for parts" and reason `parts_missing`, when the drawer shows, then it reads "Question from Naomi", "#1842 · Drain cleaning · Dec 9, 2026", "Their note", "“I paid $38.42 for parts”" and "Reason: Parts missing"
- [ ] Given the reasons `wrong_price` and `not_my_job`, when their asks show, then they read "Reason: Wrong price" and "Reason: Not my job"
- [ ] Given an ask with no note, when it shows, then the note card reads "No note"
- [ ] Given two asks from Naomi, when the drawer shows, then its title is "Questions from Naomi" and the asks show newest first
- [ ] Given asks from Naomi and Dani, when the drawer shows, then its title is "Questions from technicians" and each ask starts with its tech's name
- [ ] Given an ask whose tech has no name, when it shows, then the name reads "Former tech"
- [ ] Given the drawer, when it shows, then it has no Reply, no "Accept and pay" and no other button that changes money

## States

- [ ] Given the asks are loading or failed, when the page shows, then there is no questions line and no "(disputed)", and balances, Close week and the history work as before
- [ ] Given the next page failed, when the drawer shows, then the shown asks stay and Show more asks again
- [ ] Given asks were held, when the browser goes offline, then the held line and drawer still show

## Permissions (display only; the API decides, 8.6, ADR 0010)

- [ ] Given a person with `balance.view_all` in two businesses, when the page opens, then `listFixRequests` names the first business by id
- [ ] Given a person with no business giving `balance.view_all`, when the page shows, then "No access to money" shows and `listFixRequests` is not asked
- [ ] Given business A's asks are shown, when the business in view changes to B, then A's asks are not kept while B's load
- [ ] Given `listFixRequests` answers 403 or 404, when the page shows, then no ask shows and the rest of the page stays

## Out of scope

- "Accept and pay" and the "If you accept" card, Reply, holding disputed lines, receipts, the
  pay run page, notifications, answered asks. See `shape.md` (needs-edan questions there)
