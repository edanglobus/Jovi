# Acceptance: what a refusal still leaves on the phone (B743)

Sources: `reference/v0-acceptance.md` ("Disabling a tech blocks that business at once") and B731's approved rule. "Refused" is
`not_found`, `permission_denied` or `no_business`; lines marked (3) are tested with all three. "Pin" is green before and after.

## Month totals

- [ ] (3) Given a month, when its numbers are refused and the next read has no network, then "You no longer have access to this business." still shows and no amount does
- [ ] Given two months read before, when one's numbers are refused, then the other shows no amount with no network
- [ ] (3) Given the months list, when it is refused and the next read has no network or gets a 500, then the same line still shows and no amount does
- [ ] Given a refused month or months list, when access is back and it is opened again right away, then the amounts show
- [ ] Given My settle-ups with a settle-up day, when `historyMonths` is refused and the next read has no network, then the day is gone and the balance stays
- [ ] Given My month with a settle-up day, when `historyMonths` is refused and the next read has no network, then the day is gone and the month's pay stays
- [ ] Given a refused months list in History, when My settle-ups or My month opens with no network, then it opens with no settle-up day and does not crash

## A list left before its refusal lands

- [ ] Given two techs' settle-ups read before, when one is asked again, the screen is left and the refusal then lands, then the other shows no name or amount with no network
- [ ] Given two techs' lines read before, when the same happens, then the other tech's page shows no line with no network
- [ ] Given a month's jobs under two filters, when the same happens to the jobs under one, then no job shows under the other with no network
- [ ] Given two months read before, when one is left and its numbers' refusal then lands, then the other shows no job and no amount with no network

## One opened settle-up

- [ ] (3) Given a settle-up opened before, when the settle-ups list is refused, then opening it with no network shows no name, amount, job or Export
- [ ] Given a settle-up opened before, when My settle-ups' balance or list is refused, then the same
- [ ] Given such a settle-up, when access is back and it is opened again right away, then it shows
- [ ] Pin: given the settle-ups list and one settle-up, when only that one is refused, then the list stays

## Unchanged

- [ ] Pin: given a month, the months list or a settle-up with data, when a read has no network or gets a 500, then the data stays

## Permissions

- [ ] Given two businesses read before, when A's settle-ups list or months are refused, then B's settle-ups, opened settle-up and month totals stay

## Out of scope

- `apps/mobile/AGENTS.md`, owner-job, past-job and search: open PRs change them ("Left" in `shape.md`)
- The filter sheet's job count, a refused export, Question a line (as in B731), the web, the API
