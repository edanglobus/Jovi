# Shape: Sign-out warning with unsent changes (B243)

## Source

- Issue #247, Edan 2026-12-18: "Warn with the count of unsent changes and offer 'Stay signed in'
  and 'Sign out and drop them'"
- Design (approved 2026-12-18): `design/mobile/new-new-job-extras-sign-out-and-notices/me-sign-out-unsent-changes.png`
  (N.4, Figma `209:8710`): warning icon, "3 changes not sent yet", "2 status moves and 1 closed
  job are still on this phone. If you sign out now, they are dropped.", the main button "Stay
  signed in", red text button "Sign out and drop them"
- B94 (`2026-12-15-0715-offline-moves`) Out of scope: sign out warns when closes or moves wait.
  Product spec F15 (one action queue on the phone)

## Scope

Me tab, Sign out. Mobile app only. No route, no table.

- Count: the entries of the person's action queue that wait to be sent (the same count as the
  offline bar, "Offline, 3 waiting"). Refused ("not sent") rows are not counted and stay as today
- Nothing waits: sign out at once, as today
- Something waits: the dialog. "Stay signed in" (and the phone's back) closes it, nothing changes.
  "Sign out and drop them": the waiting entries leave the phone (a photo's kept file too), then
  sign out

## Decisions (autopilot, small and reversible)

- **Body words** name each kind that waits, from the design: "2 status moves", "1 closed job",
  and "1 photo" / "N photos" (the queue also holds B171 photos, counted by the bar), joined with
  ", " and " and ". One change: "... is still on this phone. If you sign out now, it is dropped."
- **Read before counting**: the tap reads the saved list first (a list not yet loaded counts 0);
  a read that fails uses the list as last loaded
- **A drop that fails** (locked keychain) still signs out: the person asked to leave, and a list
  that stayed is that person's alone (B94: one list per person) and sends at their next sign in
- **Where**: the shell owns the button and the dialog; tech-job owns the queue and hands the
  shell two functions (count, drop) the way it hands the waiting count (`use-waiting.ts`), so the
  shell never imports tech-job (tech-job imports shell)
- **Dialog**: a third copy of the centered dialog (OverlapDialog, SettleDialog). Moving it to
  `@jovi/ui` needs its Figma node, a story and a visual baseline: suggested row in the PR

## Touches

`apps/mobile/src/features/shell`, `apps/mobile/src/features/tech-job` (`close-outbox.ts`,
`hooks/use-close-outbox.ts`), `apps/mobile/src/i18n`. No API, no tables.
