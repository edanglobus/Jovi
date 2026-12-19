# Acceptance: One REQUEST_DELIVER_MAX constant (B249)

Sources: backlog B249; PR #364 review finding. Tests in `apps/api/src/platform/outbox.test.ts`.

- [ ] Given `platform/outbox`, when it is imported, then it exports `REQUEST_DELIVER_MAX` equal to 5
- [ ] Given the files under `apps/api/src`, when they are read, then only `platform/outbox.ts` defines `const REQUEST_DELIVER_MAX`
- Unchanged: every handler still calls `deliverDue(5)` after commit; the existing handler tests stay green

## Out of scope

- Changing the value, or a per-business setting
- Moving other outbox numbers (`MAX_PER_RUN`, `OUTBOX_POLL_MS`)
