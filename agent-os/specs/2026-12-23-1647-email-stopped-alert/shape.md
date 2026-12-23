# Shape: email-stopped-alert

Backlog: B509. When emails stop, Edan hears it from Google, not from a customer:
within minutes for login codes, invites and limits, within about 15 minutes (the last retry) for customer emails.

## What exists today

- `email_code_send_failed` is one ERROR line and one `ErrorReporter` capture, but the reporter is the
  no-op: Sentry has no account or DSN. Since B468 and B510 a failed reset or email change answers 200,
  so nothing else shows it
- There is no alert policy and no notification channel in the repo. The only alerts are the billing
  budgets, in `infra/terraform/bootstrap`
- The API logs JSON to Cloud Logging (`jsonPayload.message`, `severity`)

| Log line                                                                                                 | Level | Alert | Means                                           |
| -------------------------------------------------------------------------------------------------------- | ----- | ----- | ----------------------------------------------- |
| `email_code_send_failed`                                                                                 | error | yes   | A login, sign-up, reset or change code not sent |
| `invite_email_send_failed`                                                                               | error | yes   | An invite not sent                              |
| `email_change_notice_failed`                                                                             | warn  | yes   | "Your email was changed" not sent               |
| `email_code_daily_cap_reached`                                                                           | error | yes   | No more codes today                             |
| `email_daily_cap_reached`                                                                                | error | yes   | Customer emails wait for tomorrow               |
| `email_business_cap_reached`                                                                             | error | yes   | The same for one business                       |
| `... email failed` (receipt, invoice, on the way, review, feedback; soon estimate), reason `not_allowed` | error | yes   | Our key or domain is refused                    |
| `event delivery gave up`, `queue item parked`, from `EmailSendFailed`                                    | error | yes   | The provider was down through every retry       |
| `... email failed`, reason `rejected`                                                                    | error | no    | Mostly one bad address (see Known gaps)         |
| `event delivery failed`, `queue item failed`                                                             | warn  | no    | A retry is coming                               |
| `email_daily_cap_near`                                                                                   | warn  | no    | Emails still go out                             |

## Can CI make the alert? No

`tf-apply` has no Monitoring or Logging role. Google needs three for this:
`monitoring.alertPolicyEditor`, `monitoring.notificationChannelEditor` and `logging.configWriter`.
A log-match alert needs them as much as a metric does, so no design inside the stack works with today's
rights. `tf-apply` could give itself a role (it has `projectIamAdmin`). We don't: that would go around
the person who decides on access.

## Design

`infra/terraform/bootstrap/alerts.tf`, next to the budgets, applied by Edan with his own login:

- One `google_monitoring_notification_channel` (type `email`) per environment, to `var.alert_email`
- One `google_monitoring_alert_policy` "Emails stopped" per environment with one
  `condition_matched_log`; at most one email an hour (`notification_rate_limit` `3600s`), closes itself
  after a day (`auto_close` `86400s`)
- The filter, from a list `email_stopped_events` so a name is easy to add:

  ```
  resource.type="cloud_run_revision"
  resource.labels.service_name="jovi-api"
  severity>=WARNING
  (jsonPayload.message=("email_code_send_failed" OR ...)
   OR (severity>=ERROR AND jsonPayload.error.name="EmailSendFailed" AND NOT jsonPayload.reason="rejected"))
  ```

  The second part catches every customer email, also kinds added later, with no new name
- The alert text says what stopped, for which environment, and what to check first: the Resend status page
  and quota, then the key in Secret Manager. No label extractors, so no log value goes into a label
- `alert_email` has no default: an apply can't silently skip the alert. The address lives in the
  git-ignored `terraform.tfvars`; `terraform.tfvars.example` shows a made-up one
- No API code change

## Known gaps

- **A mistyped log in or invite address can fire the alert**: Resend answers 400 or 422, and
  `email_code_send_failed`, `invite_email_send_failed` and `email_change_notice_failed` don't say it was
  `rejected`. The alert text says so. Follow-up (API code, not here): log the safe reason (`rejected`,
  `not_allowed`, `unavailable`, never the vendor's error) on these lines and leave `rejected` out of the filter
- **A bad `EMAIL_FROM` is `rejected` too** (Resend 400 or 422), so customer emails fail with no alert. Only a
  failed login code, invite or change notice fires it then. The follow-up must keep one signal for this case

## Needs Edan (one bootstrap apply on his PC, same visit as B403)

1. Add `alert_email = "..."` to `terraform.tfvars` and copy that file to the state bucket
2. `terraform apply` in `infra/terraform/bootstrap`, then the test line from `infra/README.md`

Until then this PR changes nothing in the cloud, and nobody hears when emails stop. No CI identity gets a
new right. B403 can use the same channel; if its alerts live here too, it needs no alerting right either.

## Cost

Today $0. Google's price page (read 2026-12-23) says alerting is charged "no sooner than September 1,
2027": $0.35 a month per metric reference, plus points returned, and a log-match condition returns none. So
at most about $0.35 per environment a month, $1.05 for three. The log lines exist already, and Logging's
free 50 GiB per project covers them. Source: https://cloud.google.com/products/observability/pricing

## Decisions

- **Log match, not a log-based metric**: it fires on the first line, and needs one resource, not two.
  At pilot volume one failed code already means a person who can't log in
- **`too_slow` counts too**: a provider that hangs looks like this and nothing else
- **Every environment**: dev is where real emails go out today. The fake provider never fails, so an
  environment without real email stays quiet
- **Bootstrap, not the stack**: no new CI right, no address in this public repo, and broken CI can't turn
  the alert off
- **Google sends the alert, not our API**: ours would go through the same email that broke
- **An off switch**, `email_alert_on` (default `true`): off is one line in `terraform.tfvars` and an apply,
  with no code change

Not picked:

- **Sentry**: needs an account, a DSN and an adapter. The `alert` tags stay ready for it
- **A scheduled GitHub workflow that reads the logs**: needs no apply, but it borrows the plan identity for
  another job, runs late, fires only once it is on `main`, and works from a public repo's logs

## Touches

`infra/terraform/bootstrap`, `infra/README.md`, `agent-os/standards/global/logging.md`, `scripts`
(test). Tables: none. API routes: none.
