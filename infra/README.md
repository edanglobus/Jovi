# Infrastructure (Terraform)

Every environment is code: running the same Terraform gives the same result every time.
Plan and costs: `agent-os/product/reference/infrastructure.md`. Why: `agent-os/decisions/0006-infrastructure-as-code.md`.

```
infra/terraform/
  bootstrap/   one-time, run by a person: projects, APIs, budgets, state buckets, GitHub OIDC, CI identities
  stack/       everything one environment needs (same code for dev, staging, prod)
  modules/     api-service (Cloud Run + Artifact Registry + deployer), secrets, backup, supabase-project
  envs/        <env>.tfvars (non-secret values) and <env>.gcs.tfbackend (where state lives)
```

## What each environment gets

| Piece                   | Resource                                                                  |
| ----------------------- | ------------------------------------------------------------------------- |
| API                     | Cloud Run `jovi-api` (us-east1, scale to zero, max instances capped)      |
| Images                  | Artifact Registry `jovi` (keeps 20 newest, deletes older than 30 days)    |
| Secrets                 | Secret Manager containers; values added by a person, never in code        |
| Database, auth, storage | Supabase project `jovi-<env>` (us-east-1), phone login settings           |
| Backups                 | Versioned GCS bucket in us-central1, create-only writer, hourly job later |
| CI access               | Workload Identity Federation (no JSON keys), apply only from its env      |

## Flow

- Pull request touching `infra/terraform/**`: CI job `infra` runs fmt, validate, tflint (no cloud
  access). Once enabled, the Infra workflow also posts a plan for dev, staging and prod.
- Merge into `develop`: apply to **dev**. Merge into `main`: apply to **staging**, then **prod**
  (set the GitHub environment `prod` to require your approval).
- The API image is deployed by CI with `gcloud run deploy --image`; Terraform ignores only the
  image tag and owns all other settings.

## First-time setup (once, about 30 minutes)

You need: a Google Cloud billing account, a Supabase account with an organization (Pro plan for
prod, set in the Supabase dashboard), `gcloud` and Terraform 1.17 installed.

1. **Bootstrap** (your own login, local state):

   ```bash
   gcloud auth application-default login
   cd infra/terraform/bootstrap
   cp terraform.tfvars.example terraform.tfvars   # fill billing account and 3 project ids
   terraform init && terraform apply
   ```

   Keep `terraform.tfstate` from this folder in your password manager. It is git-ignored.
2. **Fill the env files** from the outputs: project ids and `github_wif_pool` in
   `envs/<env>.tfvars`, bucket names in `envs/<env>.gcs.tfbackend`, your Supabase org slug.
   Commit through a PR.
3. **GitHub settings** (Settings > Secrets and variables > Actions):
   - Variables: `GCP_WIF_PROVIDER`, `TF_PLAN_SA_dev|staging|prod`, `TF_APPLY_SA_dev|staging|prod`
     (from the bootstrap output), then `TF_ENABLED=true`
   - Secret: `SUPABASE_ACCESS_TOKEN` (Supabase > Account > Access tokens)
   - Environments: create `dev`, `staging`, `prod`; on `prod` add yourself as required reviewer
4. **Secret values** after the first apply, for example:

   ```bash
   printf '%s' "$VALUE" | gcloud secrets versions add sentry-dsn --data-file=- --project=<project>
   ```

   Then list it under `api.secret_env` in that env's tfvars, so Cloud Run mounts it.

## Local checks

```bash
cd infra/terraform
terraform fmt -recursive
terraform -chdir=stack init -backend=false && terraform -chdir=stack validate
tflint --init && tflint --recursive
```

Lock files hold linux_amd64 hashes (what CI uses). On a Mac run
`terraform -chdir=stack providers lock -platform=linux_amd64 -platform=darwin_arm64` once.

## Not yet in code (next steps)

- Backup job image (pg_dump + upload) and nightly photo sync; then set `backup.image`
- API deploy workflow (build, push to Artifact Registry, `gcloud run deploy`)
- Custom domain and Cloudflare DNS, Sentry project, Twilio number (A2P 10DLC), EAS projects
- Helm chart: only when we move to GKE (stage 3). Cloud Run does not use Helm
