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
