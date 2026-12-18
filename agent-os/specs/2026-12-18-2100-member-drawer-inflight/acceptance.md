# Acceptance: Member action in flight keeps to its own drawer (B258)

Sources: B245 spec `2026-12-18-1645-web-member-actions` acceptance (Save closes the drawer, errors
read in the drawer), AI review on PR #372 (`hooks/use-member.ts`: Close and opening another row
are not blocked while a save or turn off is in flight, so its answer closes the other tech's
drawer or shows its error there). Tests: `components/MemberDrawer.dom.test.tsx`.

## Action in flight

- [ ] Given Dani's Save has not answered and the owner closes her drawer and opens Mike's, when Dani's save lands, then Mike's drawer stays open
- [ ] Given Dani's Save has not answered and the owner closes her drawer and opens Mike's, when Dani's save fails, then Mike's drawer shows no error

## Permissions

No change: a 403 or 404 on any member action still closes the drawer and hides the team (B245
Errors line), whichever tech is open.

## Out of scope

- Blocking Close or other rows while an action is in flight (the buttons of the open drawer stay
  off until the answer, as in B245)
- Any API, contract or database change
