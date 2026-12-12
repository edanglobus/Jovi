# infra: rules for agents

Read `agent-os/standards/infra/terraform.md` first. Setup steps: `infra/README.md`.

- Every cloud resource lives in Terraform. No clicking in a console, no `gcloud ... create`
- Same code for every environment (`terraform/stack`). Environments differ only in `envs/<env>.tfvars`
- Locally you may run `fmt`, `validate`, `tflint` and `plan`. Never `apply`, `destroy`, `import`
  or `state rm/mv` (a hook blocks them). Real changes go through a PR and the Infra workflow
- No secret values in `.tf` or `.tfvars`. Make the secret container in Terraform, the person adds
  the value with `gcloud secrets versions add`
- Generated passwords use `ephemeral` + write-only arguments, so they never reach state
- Anything that would destroy data (`prevent_destroy`, `deletion_protection`, a locked bucket) is
  changed only when the person asks for it in their own words
