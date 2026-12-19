# Terraform

Everything in the cloud is code in `infra/terraform`. The goal: the same commands give the same
environment every time, and every change is reviewed in a PR.

- **One stack, many envs**: `stack/` is shared; only `envs/<env>.tfvars` changes. Never copy the
  stack per environment. A difference between envs is a variable with a comment saying why
- **Modules** in `modules/<name>/` with `main.tf`, `variables.tf`, `outputs.tf`, `versions.tf`.
  One job per module. Every variable and output has a `description` (tflint checks)
- **Names**: resources and variables `snake_case`; cloud names `kebab-case` (`jovi-api`). Use
  `this` for the only resource of its kind in a module
- **Versions pinned**: `required_version` and `~>` provider versions everywhere; commit
  `.terraform.lock.hcl`
- **State** in a versioned GCS bucket per environment. Never edit or commit state
- **Secrets**: never in `.tf`, `.tfvars` or outputs. Make the container; a person adds the value.
  Generated passwords: `ephemeral` + `*_wo` write-only arguments
- **Least privilege**: one service account per job (runtime, deployer, backup writer, scheduler),
  only the roles it needs, bound to the single resource when possible
- **Data safety**: `prevent_destroy` or `deletion_protection` on databases, buckets and services
  in prod. Lock a retention policy only on the person's explicit request (it cannot be undone)
- **CI only**: plan on PR, apply after merge in the matching GitHub environment. Agents run
  `fmt`, `validate`, `tflint`, `plan` only
- **Comments** say why (cost, safety, an order that matters), not what the block is
