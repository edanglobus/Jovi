# Acceptance: email-stopped-alert

Tests read the Terraform as text, like `scripts/backup/release.test.mjs`: `scripts/email-alert.test.mjs`.
CI's `infra` job runs fmt, validate and tflint.

## What fires

- [ ] Given the alert's event list, when the API source is read, then every name in it is really logged there
- [ ] Given the API source, when a constant `email_*` or `invite_email_*` event ending in `_failed` or `_reached` is logged as warn or error, then it is in the alert's list (a new one can't be forgotten)
- [ ] Given a customer email whose provider refuses our key, or that failed on every retry, when the filter is read, then ERROR lines with `error.name` `EmailSendFailed` match, whatever the message
- [ ] Given an `EmailSendFailed`, when the API logs it as `error`, then the line has `error.name` `EmailSendFailed`, the field the filter reads
- [ ] Given one bad address (`reason` `rejected`), when the filter is read, then it is left out
- [ ] Given the filter, when it is read, then it covers only the `jovi-api` Cloud Run service, and `email_daily_cap_near` is not in the list

## Who hears

- [ ] Given each environment, when the Terraform is read, then it has one email channel and one policy that uses that channel
- [ ] Given many failures, when the policy is read, then it sends at most one email an hour
- [ ] Given no `alert_email`, when the variable is read, then it has no default, and a value without `@` is refused

## Privacy and access

- [ ] Given the alert's text and labels, when they are read, then there is no label extractor, and the address comes only from `var.alert_email`
- [ ] Given the CI identities, when `apply_roles` and `plan_roles` are read, then neither has a Monitoring or Logging role

## By hand, after Edan's apply

- [ ] Given dev, when the test line from `infra/README.md` is written to the log, then the alert email arrives within minutes

## Out of scope

- Backup alerts (B403), 5xx, latency and uptime alerts, Sentry
- An alert when no email was even tried, or when Resend accepts an email that never arrives (bounces)
- Texts (`sms_send_failed`): SMS is fake in V0
