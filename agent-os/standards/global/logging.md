# Logging

Logs answer "what happened to this request, for this business?" in seconds. Code:
`apps/api/src/platform/logger.ts` and `platform/http/context.ts`.

- Use the request logger: `c.get("logger")` in routes, or a logger passed in `deps`. Never
  `console.*` (Biome blocks it), never `process.stdout` outside `logger.ts`
- One JSON line per event: `severity`, `message`, `time`, `requestId`, plus fields
- `message` is a short constant phrase: `"job closed"`. Data goes in fields, not in the text:
  `logger.info("job closed", { jobId, businessId, totalCents })` (searchable, no PII by accident)
- Add context once with `logger.child({ businessId, userId })`, not on every call

| Level   | When                                          | Example                               |
| ------- | --------------------------------------------- | ------------------------------------- |
| `debug` | Detail for local dev. Off in prod             | `"offer timer started"`               |
| `info`  | A business event or request finished          | `"job closed"`, access log            |
| `warn`  | Expected failure or something odd but handled | `"expected error"`, retry 1 of 3      |
| `error` | Unexpected failure, a person may need to look | `"unexpected error"`, SMS send failed |
| `fatal` | Process can't go on and will exit             | `"uncaught exception"`                |

- Never log: phone, email, address, customer name, tokens, passwords, keys, full request bodies,
  raw URLs with query strings. Log ids instead (`customerId`). `redact()` is a safety net for
  known keys, not permission to pass personal data
- Log errors as a field: `logger.error("sms send failed", { error })`. The logger keeps name,
  message, stack, code and cause. A `ZodError` in it says only where and what kind (`platform/safe-error.ts`).
  The error tracker is inside `safeReporter` in `server.ts`, so it never gets the raw one either
- Every request gets `requestId` (from `x-request-id`, else the Cloud Run trace id). It is sent
  back in the `x-request-id` header and in every error body, so a support case maps to logs
- Logs link to Cloud Run traces via `logging.googleapis.com/trace` (set `GCP_PROJECT_ID`)
- Background jobs and event listeners: `logger.child({ jobName, eventName, eventId })`
- Business facts that must be kept (who changed a price) go to the audit log table, not logs.
  Logs are kept 30 days

## Monitoring

- Errors: Sentry (free plan, B860), on only with a DSN. API: the `ErrorReporter` port. Web and phone: `reportError` of
  `features/error-tracking`, for an error nobody expected, never for an API answer. Every report passes `cleanReport`
  (`@jovi/shared`), which keeps only the fields and tags it names: a new tag goes in its list, with ids and codes only.
  Give it route patterns (`/e/:token`), never the URL. The same error leaves once in 5 minutes, so count in the log
- Logs and metrics: Cloud Logging + Cloud Monitoring (built into Cloud Run). Planned alerts: 5xx
  rate, p95 latency, and any `CRITICAL` line
- **Emails stopped**: Google emails a person (`infra/terraform/bootstrap/alerts.tf`, on after a person's
  apply). A new line that means emails can't go out is named `email_<what>_failed` or `_reached`, is
  `warn` or `error`, and goes in `email_stopped_events` there. A customer email that failed logs
  `logger.error("<kind> email failed", { error, reason })`: the alert reads both fields.
  Any other line about a failed email gets `reason: emailFailReason(error)` (`platform/email-failure.ts`):
  `rejected` is one bad address and never alerts
- **Links with a token**: Google's own request log holds full URLs. A new public page with a token in its
  path goes in `link_paths` (`infra/terraform/bootstrap/logs.tf`, a test checks)
- Uptime: Cloud Monitoring uptime check on `/health`
