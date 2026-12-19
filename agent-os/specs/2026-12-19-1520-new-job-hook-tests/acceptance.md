# Acceptance: New job hook tests (B293)

Source: backlog row B293; restates lines of the approved B80 spec
(`agent-os/specs/2026-12-19-1430-new-job-business-picker/acceptance.md`) at the hook wiring level.

## Phone: switching business

- [ ] Given a draft typed in A, when the person picks B, then the free techs read is keyed by B (techs are B's), not A
- [ ] Given the person picked B in the sheet, when last used is A, then B is chosen (a sheet pick beats last used)

## Phone: which business is chosen on open

- [ ] Given the last used business is still being read, when New job opens, then no business is chosen yet (the form waits)
- [ ] Given the last used read answers B, when New job opens, then B is chosen
- [ ] Given the last used read fails, when New job opens, then the first business by id with `job.create` is chosen

## Phone: names not loaded

- [ ] Given the names read failed, when the row is tapped, then the names are read again (`refetch` runs) and no sheet opens
- [ ] Given the names are loaded, when the row is tapped, then the sheet opens and nothing is read again
- [ ] Given the names read has not answered, when the row is tapped, then nothing happens

## Phone: the sheet (N.2)

- [ ] Given saving last used fails, when the person taps business B, then B is still chosen and the sheet closes

## Permissions

- No change: the pick is display only; `createJob` checks `job.create` in the body's business
  (B80 tests). Business A vs B: the free techs key never mixes A's and B's techs (line above)

## Out of scope

- React rendering tests; any behavior change
