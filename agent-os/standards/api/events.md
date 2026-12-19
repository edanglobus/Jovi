# Domain Events

- Past tense, PascalCase: `JobClosed`, `OfferExpired`
- Payload is ids + the facts listeners need. No full DB rows
- Every event has `businessId` and `occurredAt`
- Write the event to the outbox in the same transaction as the change. Never publish before commit
- Listeners must be idempotent: the same event may arrive twice
- New behavior = new listener. Don't add calls inside the module that publishes
