# Shape: Questions drawer error and empty states (B214)

## Scope

Fix from the #280 AI review (B196, merged). On the web `/money` page, pressing the questions line
opens the questions drawer and asks for the open asks again. If that fresh read fails, or comes
back with no open ask (the techs' asks were answered meanwhile), `QuestionsDrawer` returns `null`
while the page still holds `selected = questions`: the owner pressed and sees nothing, no error.
This item makes the open drawer always show something: the asks, a loading state, an error with
Try again, or an empty state. Web only. **No API, contract or DB change.**

Sources: `reference/product-spec.md` 8.6 (owner sees balances and fix asks), B196 spec
(`../2026-12-15-1445-fix-requests-web/`, "States"), `standards/web/app.md` (page states:
loading, empty, error; `EmptyState`, `LoadingState`, `ErrorState`), `standards/global/errors.md`
(no silent failure). Review comment: `QuestionsDrawer.tsx:33` on PR #280.

## Design (which frame wins)

- `design/web/new-money-and-payroll-web/payroll-dispute-drawer.png` (approved 2026-12-13) has
  only the filled drawer. The other states use the approved library states already used by the
  B102 drawers beside it: `LoadingState`, `ErrorState` (title + Try again, like
  `TechDrawer` "Couldn't load lines") and `EmptyState`. No new component

## The drawer, open (`selected.kind === "questions"`)

1. **Asks held**: the drawer shows them as today, also while the fresh read runs (TanStack keeps
   the held data while it refetches)
2. **Fresh read failed** (first read or refetch, 403/404 too): the drawer stays open with title
   "Questions from technicians" and `ErrorState` "Couldn't load questions" with Try again. Try
   again asks again; while it runs the drawer shows `LoadingState`; on success it shows the asks
3. **No open ask** (the read came back empty): the drawer stays open, same title, `EmptyState`
   "No open questions", body "Questions from your technicians show here." Closing works as
   always
4. **No asks yet and reading**, or the business time zone still loading: `LoadingState`
   "Loading questions…" instead of `null`
5. **Page around it** unchanged (B196): a failed or empty read hides the questions line and
   "(disputed)"; the rest of the page works. The next page failing keeps the shown asks (B196)

## Decisions (autopilot, small and reversible)

- **Show the error, not the held asks**, after a failed refetch: the backlog row and the review
  ask for the error state, and B196 already hides held asks on a failed fresh read (page line).
  Keeping one rule for line and drawer keeps them in step
- **State in plain `.ts`**: a `questionsDrawerState(view, timeZone)` in `questions.ts`
  (`loading | error | empty | ready`), tested in node; the hook gives `loading`, `failed` and
  `onRetry`; the component switches on the state
- Words in `src/i18n/en.ts` under `money.questions.*` (`loading`, `error`, `empty`,
  `emptyBody`); "Try again" is `ui.error.retry`

## Out of scope

- Answering asks ("Accept and pay", Reply) and holding disputed lines: B196 needs-edan #282, #267
- The other two #280 review notes: the fix request query for people without
  `balance.view_all` (wasted 403 calls) and "(disputed)" only from loaded pages. Not in this row
- An offline-specific drawer state: held asks stay under the page's offline banner (B196)
