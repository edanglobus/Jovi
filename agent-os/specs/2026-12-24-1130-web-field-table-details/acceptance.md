# Acceptance: web placeholder contrast, and the way back from an empty table page (B444, web part)

Each line becomes one test with the same words. Tests are written before code.

## Placeholder

- [x] Given the web Input, then its placeholder is text-text-quaternary, not text-text-placeholder
- [x] Given the web Textarea, then its placeholder is text-text-quaternary, not text-text-placeholder

The first changes the class named in the old test of `Input.test.tsx` ("Given the input, then it is 40 px high…").
That the pair meets 4.5:1 is already tested in `contrast-pairs.test.ts`.

## An empty later page

- [x] Given pages from the API, page 3 of 3, no rows and empty, then empty shows and the footer stays: "Page 3 of 3",
      Next is disabled, and Previous calls onPageChange with 2
- [x] Given page 2 with no rows and a pageCount that shrank to 1 or 0, then the footer says "Page 2 of 2" and Previous
      calls onPageChange with 1
- [x] Given page 2 or later with rows and pageCount 1, then the footer stays: "Page 2 of 2", and Previous calls
      onPageChange with 1
- [x] Given page 3 with no rows and a pageCount that shrank to 1, then Previous calls onPageChange with 1
- [x] Given a window under 900 px, card, page 3 of 3, no rows and empty, then Previous is there and works
- [x] Given page 1 with no rows and empty, then there is no footer, also when pageCount is more than 1

## Permissions

None: look and one footer of a UI kit part. No data, action or route changes.

## Out of scope

- The phone parts of B444 (row press, struck canceled amount, GroupCard action with no title, read only Input): they
  stay in the backlog row; PRs 901 and 902 are open in `packages/ui/src/components`
- Old fields of `apps/web` with their own `<input>` (`features/ui/TextField.tsx`, New job `Fields.tsx`): they don't
  use this token
- The struck price of a canceled job in `DataTable.stories.tsx` (`text-text-disabled`)
