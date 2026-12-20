# Shape: One REQUEST_DELIVER_MAX constant (B249)

## Scope

After B218, eight request handlers deliver the outbox rows they just wrote, right after commit
(`outbox.deliverDue(REQUEST_DELIVER_MAX)`), each with its own `const REQUEST_DELIVER_MAX = 5`
(PR #364 review finding). One number in eight places drifts. This item moves it to one exported
constant in `apps/api/src/platform/outbox.ts`, next to `OUTBOX_POLL_MS`, and makes every handler
import it.

Files: `jobs/application` (edit-job, close-job, cancel-job), `ledger/application`
(fix-requests), `dispatch/application` (pull-back, take-back, offers, hand-back).

Refactor only: same value (5), same calls, no route, no table, no app change.

## Decisions

- `platform/outbox` is one file (`outbox.ts`), and modules already import it directly
  (`../../../platform/outbox`), so the constant goes there. No new folder or index
- A guard test keeps it single: no file under `apps/api/src` other than `outbox.ts` defines
  `const REQUEST_DELIVER_MAX`
