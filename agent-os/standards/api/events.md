# Domain Events

- Past tense, PascalCase: `JobClosed`, `OfferExpired`
- Payload is ids + the facts listeners need. No full DB rows
- Every event has `businessId` and `occurredAt`
- Write the event to the outbox in the same transaction as the change. Never publish before commit
- Listeners must be idempotent: the same event may arrive twice
- A listener or queue handler that can't work before a later time throws `TryLater(at)`
  (`platform/try-later.ts`, at most 25 hours ahead): the row waits, its try is given back and
  nothing is reported. A handler may save the wait for people to see first; a failed save is a
  `warn`, and it throws the same `TryLater` (B525). Any other throw is a failure with retries
- Rows of one business moved to the same time go 20 seconds apart, so businesses take turns (B526).
  A listener's `at` is the earliest time, not the exact one. Due rows are claimed by `next_try_at`,
  not by when they were written, so turns also hold after the API slept
- New behavior = new listener. Don't add calls inside the module that publishes
