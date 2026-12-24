# "Emails stopped": Google emails a person when login codes, invites or customer emails can't go out.
# Google sends it, not our API: ours would use the same email that broke. It lives here, not in the
# stack, because it needs alerting rights, which no CI identity has.

locals {
  # Log messages of the API that mean "emails stopped". A new email_*_failed or email_*_reached
  # line goes here too (scripts/email-alert.test.mjs checks).
  email_stopped_events = [
    "email_business_cap_reached",
    "email_change_notice_failed",
    "email_code_daily_cap_reached",
    "email_code_send_failed",
    "email_daily_cap_reached",
    "email_provider_quota_reached",
    "email_receipts_cap_reached",
    "invite_email_send_failed",
  ]

  # EmailSendFailed catches every customer email, also kinds added later. Retries are warnings, so they
  # don't match. "rejected" is one bad address, not an outage: the last line leaves it out for all, and
  # keeps lines with no reason (the caps).
  email_stopped_filter = <<-EOT
    resource.type="cloud_run_revision"
    resource.labels.service_name="jovi-api"
    severity>=WARNING
    (jsonPayload.message=(${join(" OR ", formatlist("\"%s\"", local.email_stopped_events))})
     OR (severity>=ERROR AND jsonPayload.error.name="EmailSendFailed"))
    NOT jsonPayload.reason="rejected"
  EOT
}

resource "google_monitoring_notification_channel" "email" {
  for_each = var.environments

  project      = each.value.project_id
  display_name = "Alerts by email (${each.key})"
  type         = "email"
  labels = {
    email_address = var.alert_email
  }

  depends_on = [google_project_service.env]
}

# No label extractors: no value from a log line is copied into the alert's labels.
resource "google_monitoring_alert_policy" "emails_stopped" {
  for_each = var.environments

  project               = each.value.project_id
  display_name          = "Emails stopped (${each.key})"
  enabled               = var.email_alert_on
  combiner              = "OR"
  severity              = "CRITICAL"
  notification_channels = [google_monitoring_notification_channel.email[each.key].name]

  conditions {
    display_name = "The API could not send an email"
    condition_matched_log {
      filter = local.email_stopped_filter
    }
  }

  # An outage logs one line per email. One alert email an hour is enough to act on.
  alert_strategy {
    notification_rate_limit {
      period = "3600s"
    }
    auto_close = "86400s"
  }

  documentation {
    mime_type = "text/markdown"
    subject   = "Emails stopped (${each.key})"
    content   = <<-EOT
      The API in **${each.key}** could not send an email, or reached a daily limit. People may not get
      login codes, invites or receipts.

      1. The log line says which kind, and its `reason`: [open the logs](https://console.cloud.google.com/logs/query?project=${each.value.project_id}).
         One mistyped address should not send this email
      2. A name that ends in `_cap_reached` is our own limit: too many emails today, or someone abuses it
      3. Else look at Resend: its [status page](https://resend-status.com), then the quota and the domain in its dashboard
      4. All fine there? Check the key: the secret `email-api-key` in Secret Manager
    EOT
  }
}
