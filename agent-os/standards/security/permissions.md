# Permissions

- Check actions, never roles: `can(user, "job.close", job)`, not `user.role === "owner"`
- Roles are lists of actions, stored per business. The matrix lives in the source spec 8.6
- Three layers: UI hides (comfort only), API middleware blocks (deny by default), RLS is the net
- Techs see a customer (name, phone, address, notes) only on their own active job, never after close (#206)
- A route handler calls `assertCan` or `assertMember` with the record's (or body's) business, or its
  contract says why not (`noBusinessCheck`). `mountRoute` answers 500 without one, and
  `platform/http/record-checks.test.ts` reads every `*.routes.ts` (B40). The runtime guard runs
  after the handler (a net: the test is the real enforcement), and it proves a check ran, not
  that it named the right business. So check first, before any side effect
- The token lists at most 20 businesses (oldest membership first); the rest answer 404. When it leaves any out, the token carries `businesses_truncated: true` and the API writes one warn line per request ("token left out businesses", user id and business count only), B92
- Every permission rule has a test, including "tech A can't see tech B" and "business A can't see B"
- The API gate reads token claims, which stay up to 1 hour after a tech is disabled (B29). So a
  use case reaches a live `platform.can()` (a definer function or RLS) before any side effect,
  such as an SMS, a payment or a vendor call
- A queue kind's action is its `platform.queue_kinds` row, added by the module's migration next to
  `defineQueueKind(name, { schema })`; `platform.enqueue` reads it and checks it live with
  `platform.can()` before it writes the row. A kind with no row is refused (B200, B224).
  The row keeps `requested_by`; `platform.claim_queue` asks `platform.person_can()` again before it
  hands the row out and sets it `dropped` when the right is gone (B225)
