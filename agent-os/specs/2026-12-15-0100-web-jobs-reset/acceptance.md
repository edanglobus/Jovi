# Acceptance: Web jobs table resets when the business or page changes (B158)

Sources: B101 spec `2026-12-15-0030-web-jobs-table` acceptance ("when the business in view
changes to B", "Any change goes back to page one", Job drawer), AI review on PR #182
(`hooks/use-jobs.ts`: cursors, filters, search and the open row are kept across a business
change; the open row stays after paging or filtering). Tests: `pages/jobs-page.dom.test.tsx`.

## Business change

- [ ] Given the owner paged ahead, picked tech Dani, typed a search and opened a row in business A, when the business in view changes to B, then B's first search has no cursor, no `techIds` and no `q`, the search box is empty and no row is open

## Open row

- [ ] Given a row is open, when the owner pages ahead and back, then no row is open
- [ ] Given a row is open, when the owner changes a filter, then no row is open

## Permissions

Business A vs B is the Business change line above (no A cursor or tech ids in B's search) and
B101's line "A's rows are not kept while B's search loads". No tech or role change here.

## Out of scope

- Keeping filters per business, or in the URL
- Any API or table change
