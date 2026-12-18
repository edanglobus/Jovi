# Acceptance: Questions drawer error and empty states (B214)

Sources: B196 spec `../2026-12-15-1445-fix-requests-web/` (States), `reference/product-spec.md`
8.6, `standards/web/app.md` (loading, empty, error states), `standards/global/errors.md`. Review:
PR #280 `QuestionsDrawer.tsx:33`. State logic in `questions.ts` tested in node; the page in
`questions.dom.test.tsx`.

## Drawer states

- [ ] Given open asks were shown and the questions drawer is opened, when the fresh read fails, then the drawer stays open with the title "Questions from technicians", "Couldn't load questions" and a Try again button
- [ ] Given the drawer shows "Couldn't load questions", when Try again is pressed, then the open asks are asked again and, when they come, the drawer shows them
- [ ] Given open asks were shown and the questions drawer is opened, when the fresh read answers no open ask, then the drawer stays open with "No open questions" and "Questions from your technicians show here."
- [ ] Given open asks were shown and the questions drawer is opened, when the fresh read is still running, then the held asks show
- [ ] Given the drawer is open with no asks held, when the asks are being read or the business time zone is loading, then the drawer shows "Loading questions…"
- [ ] Given the drawer shows the error or empty state, when it is closed, then no drawer shows and the page works as before
- [ ] Given the drawer is open, when it shows, then it is never empty: it shows the asks, loading, the error or the empty state

## Page (B196 unchanged)

- [ ] Given the fresh read failed or answered no open ask, when the page shows, then there is no questions line and no "(disputed)", and balances, Close week and the history work as before
- [ ] Given the next page failed, when the drawer shows, then the shown asks stay and Show more asks again

## Permissions (display only; the API decides, 8.6, ADR 0010)

- [ ] Given the drawer is open, when the fresh read answers 403 or 404, then the drawer shows "Couldn't load questions" and no ask
- [ ] Given business A's drawer is open, when the business in view changes to B, then the drawer closes and A's asks are not shown

## Out of scope

- Answering asks, holding disputed lines, the query for people without `balance.view_all`,
  "(disputed)" beyond loaded pages, an offline drawer state. See `shape.md`
