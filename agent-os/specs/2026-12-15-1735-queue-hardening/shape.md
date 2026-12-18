# Shape: work queue time limit, payload schema and action check (B200)

## Scope

Three gaps the B172 reviews left in the work queue (`agent-os/specs/2026-12-15-1030-job-queue`),
closed before the first real kind lands (B173 exports, B174 cleanup, B177 stats check):

1. **Handler time limit.** A handler that hangs holds the worker run forever: later items wait,
   and the 10 minute lease runs out, so another API instance runs the same item again
2. **Per-kind payload schema at enqueue.** Today `enqueue` takes `kind: string` and
   `payload: unknown`; a typo in the kind or a wrong payload is only found by the handler, up to 5
   tries later, and the item parks. Each kind now declares its payload schema once; `enqueue`
   and the worker both check it
3. **The action is checked first.** `platform.enqueue` checks membership only, so any active
   member (a tech) could add an owner's kind (an export). Each kind now names the action
   (`PermissionKey`) a caller needs, and `platform.enqueue` checks it live with `platform.can()`
   before it writes a row (`standards/security/permissions.md`: a live check before any side
   effect; token claims can be an hour old)

Plus the B175 rule for handlers: a handler runs outside any transaction, so the
`outsideTransaction`-wrapped ports that `app.ts` hands to modules work inside it.

## API (`apps/api/src/platform/queue.ts`, exported like today)

- `defineQueueKind(name, { action, schema })`: `name` lower case with dots and underscores
  (the SQL rule, checked here too: throws on `Exports.Build`), `action: PermissionKey`
  (`@jovi/shared`), `schema`: a zod schema of the payload (ids only). Answers a typed `QueueKind<P>`. Modules
  define their kinds in their own folder and export the handler entry through `index.ts`
- `enqueue(query, kind, { businessId, payload, runAt? })`: parses `payload` with
  `kind.schema` first; a mismatch throws `QueuePayloadInvalid` (names the kind and the bad
  paths, never a value) before any query, so no row is written and the use case's transaction
  rolls back. Then calls `platform.enqueue(business, action, kind, payload, run_at)` with the
  parsed payload
- `queueHandler(kind, run)`: one entry; `run(item, { signal })` gets `item = { id, businessId,
  kind, payload: P, tries }` and `signal`, an `AbortSignal` aborted when the time limit passes
- `createQueueWorker({ db, handlers, logger, errorReporter, handlerLimitMs? })`: `handlers` is a
  list of `queueHandler` entries (was a kind -> function record). Two entries for one kind throw
  when the worker is built. `app.ts` passes `[]` (no kinds yet)
- Worker, per item: no entry -> fails as today ("no handler"). Payload does not match the
  kind's schema -> no handler runs, marked failed with `QueuePayloadInvalid` (kind and paths
  only), so SQL-written rows (B174 pg_cron) with a bad payload park after 5 like any failure.
  Otherwise the handler runs outside any transaction, raced against the time limit
- **Time limit `QUEUE_HANDLER_LIMIT_MS = 5 * 60_000`** (5 minutes), a named constant in
  `queue.ts` next to `QUEUE_POLL_MS`; `handlerLimitMs` overrides it for tests only. Past it: the
  signal aborts, the row is marked failed with `QueueTimeout: handler ran over 300000 ms`, the
  worker moves to the next item. A later finish of that handler marks nothing (one mark per
  claim). The timer is cleared when the handler ends, and `unref`'d
- Handlers stay idempotent: a timed-out handler that ignores its signal may still be running
  when the 30 s backoff ends and the item runs again

## Database (migration `20261215184000_queue_action_check.sql`)

- Drop `platform.enqueue(uuid, text, jsonb, timestamptz)`; create
  `platform.enqueue(business uuid, action text, kind text, payload jsonb, run_at timestamptz
  default now())`. Refuses `42501` unless `platform.can(business, action)` (live: active member,
  live role, role holds the action; covers the old membership check). Same body otherwise
  (caller's transaction, `coalesce(run_at, now())`). Same `security definer`,
  `search_path = ''`, revoked from public, anon, authenticated, service_role; granted to
  `jovi_api`. Dropping the old one leaves no path that skips the action check
- Table `platform.queue` unchanged (no new column: the action is checked at enqueue, the
  handler runs as the system). pg_cron SQL still inserts directly as the owner (B174)
- `supabase/tests/business_isolation.sql`: the definer list names the new signature
- No caller of `platform.enqueue` exists yet outside the tests, so the signature change breaks
  nothing; B172's pgTAP and DB API tests move to the new signature with the same assertions

## Routes

No route added or changed.

## Decisions

- No new product rule. Sources: backlog B200 (from the B172 reviews), B172 spec (ids-only
  payload, handlers check their payload, idempotent), `standards/security/permissions.md` (a live
  `platform.can()` before any side effect; check actions, not roles), B175
  (`outsideTransaction` wrapping, no vendor call inside a transaction)
- Time limit 5 minutes: half the 10 minute lease, so a hung handler is marked failed by its own
  worker well before the lease ends and another instance claims it. A big export (B173) is
  expected to take well under a minute at pilot size. Technical default, not a product rule;
  one constant to change (reversible). Not an env var: no environment needs a different value
- The action lives on the kind, not on each `enqueue` call, so a use case can't forget it or pass
  the wrong one
- A JS promise can't be killed, so the limit frees the worker and marks the row; the handler is
  asked to stop through `signal`. Handlers pass `signal` to their vendor calls where they can
- A payload that fails its schema in the worker is marked failed like any error (retries, then
  parks after 5) instead of a new "park now" SQL function: with the check at enqueue it can only
  come from SQL-written rows or a schema change, and parking it still reaches a person
