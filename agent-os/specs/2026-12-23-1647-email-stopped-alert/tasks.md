# Tasks: email-stopped-alert

Status: built, waits for Edan's apply
Spec approved by: nobody yet. An operations chore, built by autopilot's default on 2026-12-23. It takes
effect only when Edan runs the apply himself, so his apply is the approval

- [x] 1. Spec
- [x] 2. Red: `scripts/email-alert.test.mjs`, and the `error.name` line in `apps/api/src/integrations/email/email.test.ts`
- [x] 3. `bootstrap/alerts.tf`, `alert_email` in `variables.tf` and `terraform.tfvars.example`
- [x] 4. `terraform fmt`, `validate`, `tflint`. No plan or apply: both need Edan's login
- [x] 5. `infra/README.md`: what the alert covers, Edan's steps, and the test line (`gcloud logging write` with
      `--payload-type=json --severity=ERROR --monitored-resource-type=cloud_run_revision` and
      `service_name=jovi-api`), quoted for PowerShell too
- [x] 6. `standards/global/logging.md`: a new "emails stopped" event goes on the alert's list
- [x] 7. Reviews (code, security, spec), `pnpm verify`, retro, PR ready
