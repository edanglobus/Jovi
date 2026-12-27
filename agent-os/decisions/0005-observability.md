# 0005 Logs, errors and monitoring

Status: accepted
Date: 2026-12-12

## Context

Edan wants clear tracking of logs and errors at a high industry standard, and room for an
external monitoring tool. The DevOps plan already uses Cloud Run and Sentry free tier.

## Decision

- JSON logs to stdout in Cloud Logging format, one request id per request linked to the Cloud
  Run trace, PII redaction in the logger
- One error model: `Result` for expected failures, `AppError` with kind + code at the edge, one
  error handler that logs, reports and returns `{ error: { code, message, requestId } }`
- Error tracking through an `ErrorReporter` port (noop now, Sentry adapter next), Sentry React
  Native in the app's root error boundary
- Lint enforcement: no console, no empty catch, throw only errors, no floating promises

## Consequences

Any user report with a request id maps to logs, trace and Sentry event. Swapping Sentry for
another tool is one adapter.

## Update 2026-12-27 (B860)

Sentry is in, for the web too. The API uses `@sentry/core`, not `@sentry/node`: the latter hooks into http, the database and
the console, where customers' data is. One project for the three apps, free plan. The phone's JS grows by 1.3 MB for iOS crashes and readable
stacks. Spec: `agent-os/specs/2026-12-27-1430-error-tracking`.
