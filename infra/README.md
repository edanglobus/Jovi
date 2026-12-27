# Infrastructure (Terraform)

Every environment is code: running the same Terraform gives the same result every time.
Plan and costs: `agent-os/product/reference/infrastructure.md`. Why: `agent-os/decisions/0006-infrastructure-as-code.md`.

```
infra/terraform/
  bootstrap/   one-time, run by a person: projects, APIs, budgets, the "emails stopped" alert,
               the log rule for link tokens, state buckets, GitHub OIDC, CI identities, the shared API image registry
  stack/       everything one environment needs (same code for dev, staging, prod)
  modules/     api-service (Cloud Run + deployer), secrets, backup, supabase-project
  envs/        <env>.tfvars (non-secret values), <env>.gcs.tfbackend and bootstrap.gcs.tfbackend (where state lives)
```

## What each environment gets

| Piece                   | Resource                                                                     |
| ----------------------- | ---------------------------------------------------------------------------- |
| API                     | Cloud Run `jovi-api` (us-east1, scale to zero, max instances capped)         |
| Images                  | One shared registry `jovi-api` in the prod project (see Deploy below)        |
| Secrets                 | Secret Manager containers; values added by a person, never in code           |
| Database, auth, storage | Supabase project `jovi-<env>` (us-east-1), phone login settings              |
| Backups                 | GCS bucket in us-central1 with a 30-day delete stop, create-only backup jobs |
| CI access               | Workload Identity Federation (no JSON keys), bound to env + branch           |

## Flow

- Pull request touching `infra/terraform/**`: CI job `infra` runs fmt, validate, tflint (no cloud
  access). Once enabled, the Infra workflow also posts a **dev** plan (read-only identity, dev
  Supabase token, no state lock). PR code is untrusted, so PRs never touch staging or prod.
- Merge into `develop`: apply to **dev**. Merge into `main`: apply to **staging**, then **prod**.
  Each apply runs a plan job in `<env>-plan`, then an apply job in `<env>` that re-plans and stops
  if the changes differ. Plan output is never printed in full (it can hold secrets).
- Before the first real business on **prod**: the gate in `agent-os/product/roadmap.md`
- The API image is deployed by CI with `gcloud run deploy --image`; Terraform ignores only the
  image tag and the traffic split, and owns all other settings.

## Deploy (API image): build once, promote

Workflow `deploy.yml`, why in `agent-os/decisions/0009-build-once-promote.md`.

- Merge into `develop`: job `image` looks for `code-<git tree hash>` in the shared registry. If
  this code was never built, it builds, smoke tests `/health` and pushes. Then dev's database is
  backed up and its migrations run (`db-migrate.yml`), then dev deploys it
- **No release without a backup** (B182): `scripts/backup/release.sh` runs the job `backup-release`
  and waits. It restores the backup as a test before storing it; if anything fails, the release
  stops. Prod does this in `deploy-env.yml`; when prod gets its own migration job, that one backs up
  first, so drop `backup: true` there. Only a rollback to a
  version that was live before skips it
- Every deploy (`deploy-env.yml`) starts the new version with no traffic, on its own `next` url,
  and runs `scripts/deploy-smoke.mjs` there. Only when that passed does traffic move. If it fails,
  the old version keeps serving. On dev the test also logs in as a test owner, lists jobs, creates one
  and cancels it, all in that owner's business "Deploy check". It reads the variable `SMOKE_EMAIL`
  and the secret `SMOKE_PASSWORD` of the GitHub environment (make the account with
  `pnpm --filter @jovi/api dev:test-owner <email>`); with neither set it warns and skips that part.
  The address shows in the public log, so never use a real person's
- After a failed test, traffic stays pinned to the old version, so a Terraform config change goes
  live only with the next good deploy
- Merge `develop` into `main` (merge commit, same code, same tree): no build. The **same image by
  digest** goes to staging, then to prod after your approval on the `prod` environment. Prod
  images get a `release-<sha>` tag and are kept forever. Other images live 90 days (the 30
  newest always stay), so roll back only to a version that reached prod, or a recent one
- A hotfix whose code was never built is built once on `main`, then goes the same way
- Rollback: Actions > Deploy > Run workflow, on `main` (or `develop` for dev), pick the
  environment and give an older commit sha. It reuses that image, never builds or migrates, and
  skips the login part of the test
- Environments differ only in Terraform config and Secret Manager, never in the image
- `develop` builds the images prod runs, so protect it like `main` (PR only, required checks).
  Only the Deploy workflow in environment `build` may push images

## First-time setup (once, about 30 minutes)

You need: a Google Cloud billing account, a Supabase account with an organization (Pro plan for
prod, set in the Supabase dashboard), `gcloud` and Terraform 1.17 installed.

1. **Bootstrap** (your own login). State lives in the versioned bucket `<prod project>-bootstrap-state`.
   The very first run starts with local state, because that bucket is made here:

   ```bash
   gcloud auth application-default login
   cd infra/terraform/bootstrap
   cp terraform.tfvars.example terraform.tfvars   # fill billing account, alert email and 3 project ids
   # First run only: no bucket yet, so keep state local with a temporary override file.
   printf 'terraform {\n  backend "local" {}\n}\n' > backend_override.tf
   terraform init
   # Projects first. The provider bills API calls to the prod project, which doesn't exist yet,
   # so turn that off for this step with a temporary override file (Terraform reads *_override.tf).
   printf 'provider "google" {\n  user_project_override = false\n}\n' > bootstrap_override.tf
   terraform apply '-target=google_project.env' '-target=google_project_service.env'
   rm bootstrap_override.tf
   gcloud auth application-default set-quota-project <prod project id>
   terraform apply
   # Move the state to the bucket (fill its name in envs/bootstrap.gcs.tfbackend first).
   rm backend_override.tf
   terraform init -migrate-state -backend-config=../envs/bootstrap.gcs.tfbackend
   ```

   On another computer or later, from this folder:

   ```bash
   gcloud storage cp gs://<prod project>-bootstrap-state/bootstrap/terraform.tfvars .
   terraform init -backend-config=../envs/bootstrap.gcs.tfbackend
   ```

   Set `budget_currency` to your billing account's currency (`gcloud billing accounts describe
   <id>` shows it). Budgets in another currency fail with "invalid argument".
   On Windows, quote `-target=...` in PowerShell. If Terraform can't download the provider
   ("connection forcibly closed", an IPv6 problem), download the zip with `curl -4` into a
   folder and run `terraform init -plugin-dir=<folder>`.

   If the second apply says a `serverless-robot-prod` service account does not exist, wait a
   minute and run it again (Google creates the Cloud Run agent shortly after the API is on).

   Then create each environment's empty stack state once with your login (the CI plan identity
   is read-only and can't create it): for each env run
   `terraform -chdir=../stack init -reconfigure -backend-config=../envs/<env>.gcs.tfbackend`.

   Terraform saves the state to the bucket on every change and the bucket keeps the last 20 older
   versions. `terraform.tfvars` is git-ignored: after changing it, copy it there too
   (`gcloud storage cp terraform.tfvars gs://<prod project>-bootstrap-state/bootstrap/`).
   The bucket is private and no CI identity is granted access on it, but the prod `tf-apply` identity
   can still reach it through `roles/storage.admin` on the prod project.

2. **Fill the env files** from the outputs: project ids and `github_wif_pool` in
   `envs/<env>.tfvars`, bucket names in `envs/<env>.gcs.tfbackend`, your Supabase org slug.
   Commit through a PR.
3. **GitHub settings** (Settings > Secrets and variables > Actions):
   - Variables: `GCP_WIF_PROVIDER`, `TF_PLAN_SA_dev|staging|prod`, `TF_APPLY_SA_dev|staging|prod`
     (from the bootstrap output), then `TF_ENABLED=true`
   - Deploy variables: `API_IMAGE` and `IMAGE_BUILDER_SA` (bootstrap output),
     `API_DEPLOYER_SA_dev|staging|prod` (bootstrap output `api_deployer_service_accounts`),
     `GCP_PROJECT_dev|staging|prod`, then `DEPLOY_ENABLED=true` after the first apply
   - Environments (Settings > Environments), each with a deployment branch rule:
     `dev` and `dev-plan` only `develop`; `staging`, `staging-plan`, `prod`, `prod-plan` only
     `main`; `build` both `develop` and `main` (it may push images). On `prod` add yourself as
     required reviewer. Cloud identities trust only this
     environment + branch pair, so a different branch can't get them
   - Branch protection on `develop` like on `main` (PR only, required checks): `develop` builds
     the images prod runs, and only the Deploy workflow in environment `build` may push them
   - Secret `SUPABASE_ACCESS_TOKEN` in **each environment** (not the repo), and the repo secret
     `SUPABASE_ACCESS_TOKEN_DEV` for PR plans. A Supabase token reaches every project in its
     account, so keep dev in a separate Supabase account or org and use its token there
   - Supabase spend cap (organization > Billing > Cost Control), **Edan chooses before going live**:

     | Cap | Over the quota (Pro: 250 GB of egress a month)                 | Risk                             |
     | --- | -------------------------------------------------------------- | -------------------------------- |
     | On  | Supabase **blocks** more until the next month, for the app too | Outage for every business        |
     | Off | Billed, $0.09 a GB of egress                                   | A surprise bill, e.g. from a bug |

     Backups are the biggest user of that quota. Either way the daily backup logs a warning from 50 GB in
     30 days, and the alert on it (B403) must work before the pilot. The cap never covers compute or
     point-in-time recovery
4. **Secret values** after the first apply, for example:

   ```bash
   printf '%s' "$VALUE" | gcloud secrets versions add sentry-dsn --data-file=- --project=<project>
   ```

   Then list it under `api.secret_env` in that env's tfvars, so Cloud Run mounts it.
   After `supabase-secret-key` has its value, set `backup.image` too: without backups prod can't
   release.
   `sentry-dsn` (B860) turns on error tracking for the API and the web: see "Error tracking (Sentry)".
   `limits-hmac-secret` (32+ random characters, e.g. `openssl rand -hex 32`) is required: the API
   does not start without it, and in staging and prod so is `google-maps-api-key` (B82).
   Staging and prod also refuse a fake email or push, so they need `email-api-key`,
   `email-link-secret` and `expo-access-token` too.
   `reserved-names-hmac-secret` (32+ random characters) is required too (B37): it keys the
   HMAC of every username ever saved. Never rotate it: a new key frees every old username.
   `supabase-secret-key` is the project's `sb_secret_...` key; without
   it SMS code login answers 503, business logos show as initials and invoice PDFs have no logo
   (the logo reader, B318, B454).
   Rotating either: add a new version, then redeploy. Rotating `limits-hmac-secret` resets the
   live SMS limits (at most one day of counters) and voids codes sent in the last 10 minutes, so
   rotate off-hours.
   Never put a secret value (for example the Twilio auth token) in `supabase_settings` or any
   tfvars: those go to git. Set it in the Supabase dashboard or Secret Manager.

## Error tracking (Sentry, B860)

One Sentry project, `servlex` (platform React Native, US region, free Developer plan), for the API, the web and the
phone app. The tag `app` tells them apart, `environment` tells dev from prod. What may leave: `packages/shared/src/error-report.ts`.

1. sentry.io: sign up, data region **United States**, make the project `servlex`. Stay on the free plan. Under Settings > Security & Privacy turn
   on "Prevent Storing of IP Addresses"
2. API and web: copy the DSN (project settings > Client Keys) into a new version of the secret `sentry-dsn`, without a line break at its end,
   then uncomment `SENTRY_DSN` in that env's tfvars. Before the secret has a value Cloud Run can't start with that line
3. Phone, in Expo > project `jovi-app` > Environment variables, environment `preview`: `EXPO_PUBLIC_SENTRY_DSN` (the same DSN, plain text) and
   `SENTRY_AUTH_TOKEN` (secret; Sentry > Settings > Organization Tokens), which uploads the source maps.
   Both are read at the next iPhone build. Without the token the build passes and only the phone's stacks are hard to read

The DSN can only send errors in, but the repo is public and a stranger could use up the free plan with it: never commit it.
To turn it off, comment the line in tfvars out again; the phone needs a new build.

## Owner web (B107, ADR 0021)

The API image also holds the web build (`/app/web`, `WEB_DIR`), so the web lives on the API's
own URL (dev: https://dev.servlex.app). Same origin: `/v1` and the "Stay logged
in" cookie (`/auth/web-session`, B118) need no CORS and no proxy, and `TRUSTED_PROXY_COUNT` stays
at one. The API answers `/config.json` from its own env (`APP_ENV`, `PUBLIC_API_URL`,
`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `WEB_STAY_LOGGED_IN`, `APP_STORE_URL`, `PLAY_STORE_URL`), so each environment needs
`public_api_url` and `supabase_publishable_key` in its `envs/<env>.tfvars`. Set
`api.web_stay_logged_in = "on"` only after the GoTrue hand check
(`agent-os/specs/2026-12-15-0555-web-session-hardening/shape.md`) passed on that environment's
project. Both deploy smoke tests check `/` and `/config.json`. GoTrue's per-IP refresh limit is
shared by all web users (refresh comes from the API): watch it.

### Own domain (B129)

The domain is only a setting (`custom_domain` in `envs/<env>.tfvars`), so a new name means new
values, not new code. Dev uses `dev.servlex.app`; prod waits until the product name is final. Order:

1. A person verifies the base domain in Google Search Console, then with the same Google account
   makes the mapping by hand: Cloud Run > Domain mappings > Add mapping, service `jovi-api`. Only a
   verified owner may, and Search Console refuses `tf-apply` as one ("email not found", a Google bug)
2. In Cloudflare DNS: `CNAME`, the subdomain, to `ghs.googlehosted.com`, **DNS only** (grey cloud).
   Behind the orange cloud Google can't make the certificate, and `TRUSTED_PROXY_COUNT` is wrong
3. Set `custom_domain` and apply: Terraform imports the mapping. The certificate takes about 15 minutes, up to 24 hours
4. Only when `https://<domain>/health` answers: set `site_url` and `api.public_api_url` to it. From
   then on the web works only on the new address (one origin): a browser on the run.app url is sent
   there. The API still answers on both

Email (dev): Resend sends from `mail.dev.servlex.app` (its MX, SPF and DKIM records are under that name
in Cloudflare; DMARC is `_dmarc.servlex.app`), so prod's sender keeps its own good name. The key has
sending access only and lives in Secret Manager `email-api-key`. `support@servlex.app` is forwarded by
Cloudflare Email Routing. New key: add it as a new version, deploy, ask for a sign-up code to see that it
works, and only then disable the old version: an instance reads the newest version when it starts.

Google calls these mappings preview and not ready for production, so choose prod's way before launch.

## Alert: emails stopped (B509)

Google emails `alert_email` when the API can't send login codes, invites or customer emails, or reached a
daily email limit (ours or Resend's); at most once an hour per environment. Login codes, invites and limits:
within minutes. Customer emails when Resend is down: within about 15 minutes, at the last retry. One bad or
mistyped address that Resend refuses does not count (`reason` `rejected`). Code: `bootstrap/alerts.tf`.
**Nobody hears anything until a person applies it**: CI may not manage alerts.

Turn it on, once, from `infra/terraform/bootstrap` with your own login (new computer: first the two "On
another computer" commands above):

1. In `terraform.tfvars` add `alert_email = "<your address>"`, then keep the copy in the bucket up to date:
   `gcloud storage cp terraform.tfvars gs://<prod project>-bootstrap-state/bootstrap/`
2. `terraform plan -out alerts.tfplan`. It must say 9 to add (an email channel, an alert and
   the log rule below for each environment), 0 to change, 0 to destroy. Is the alert on already? Then 3 to
   add (the log rules), 3 to change (the alerts), 0 to destroy. Anything else: stop and ask
3. `terraform apply alerts.tfplan`
4. Test it: write one made-up line to dev's log. The email comes within minutes. No email: look in spam,
   then at Monitoring > Alerting in the dev project

   ```bash
   gcloud logging write alert-test '{"message":"email_code_send_failed","test":"yes"}' --payload-type=json --severity=ERROR --monitored-resource-type=cloud_run_revision --monitored-resource-labels=service_name=jovi-api --project=<dev project>
   ```

   PowerShell drops the inner quotes, so there run it through `cmd`:

   ```powershell
   cmd /c 'gcloud logging write alert-test "{\"message\":\"email_code_send_failed\",\"test\":\"yes\"}" --payload-type=json --severity=ERROR --monitored-resource-type=cloud_run_revision --monitored-resource-labels=service_name=jovi-api --project=<dev project>'
   ```

Turn it off: `email_alert_on = false` in `terraform.tfvars`, copy it to the bucket, plan and apply (3 to
change). For a few hours only: Monitoring > Alerting > Snooze. Another address: change `alert_email`, same steps.

## Paid features: pause, raise, look (B679)

Until the admin page can do it (B683), by hand in the Supabase SQL editor of the right project. Always through the function: a plain `update` leaves no
history. The reason is kept forever: start it with your initials, never write a customer in it. It works on the next call, no deploy.

```sql
-- Pause for everyone, and turn back on
select billing.set_feature('address_search', 'AB: Google bill looks wrong', paused => true);
select billing.set_feature('address_search', 'AB: fixed', paused => false);
-- Another number a day for all businesses together. It stays until you change it again
select billing.set_feature('address_search', 'AB: busy week', day_limit => 3000);

-- Now: paused, number, used today, when it got full (UTC), cost today in dollars
select f.key, f.paused_since, f.day_limit, d.used, d.full_at, round(d.used * f.cost_micros / 1000000.0, 2) as dollars
  from billing.features f
  left join billing.usage_days d on d.feature = f.key and d.day = (now() at time zone 'utc')::date
 order by f.key;
-- Who used the most this month
select business_id, feature, used from billing.usage
 where month = date_trunc('month', now() at time zone 'utc')::date order by used desc limit 10;
-- History
select changed_at, changed_by, what, before, after, reason from billing.admin_changes order by changed_at desc limit 20;
```

- The email "is paused until midnight UTC" came (to every admin, B848; to `SUPPORT_EMAIL` while there is none): run "Now" and "Who used the most". Normal use: raise the number. One business far above the others: leave it full and look why
- One person far above the others meets their own number first: 100 new address searches a UTC day, in all their businesses (B734). No email comes
- Turning the switch on does not lift a full day; only a higher number does
- 1,000 more address searches cost at most about $40 a day
- **`address_search` and `emails` ask the switch.** Pausing `texts` is saved but stops nothing until B687
- Pausing `emails` holds customer emails, it does not drop them (B684): each waits for the next UTC day, also when you turn it back on before.
  Only "on the way" is skipped. Login codes, invites and our own notices still go: to stop those too, use Resend
- Pausing `photos` only stops the count. A photo is always saved

## The admin page: who may open it (B680)

An admin is a row in `platform.admins`, added only here, by hand (ADR 0025). **Nothing to do until the admin page is live (B682)**: the code is set up
there. On dev first, then prod. Never write an admin's email or id in the repo or an issue.

1. Your **Supabase account** has its own 2-step code (supabase.com > Account > Security). It can add admins, so it is the real master key
2. Supabase dashboard > Authentication > Multi-Factor: **TOTP on** ("Verify" and "Enroll")
3. In the app, sign up with an email **only for admin**, a long password used nowhere else, and make no business. Each time you enter a code, Supabase logs that person out
   everywhere they are logged in without one. With your owner login that would be your phone app
4. Set up the code on **two devices**, then look in the SQL editor. Two rows `verified`, made by you just now, or stop here:

   ```sql
   select f.id, f.friendly_name, f.status, f.created_at
     from auth.mfa_factors f join identity.user_logins l on l.user_id = f.user_id
    where l.email = '<admin email>';
   ```

5. Add the row. It is refused while there is no confirmed device:

   ```sql
   insert into platform.admins (user_id)
   select user_id from identity.user_logins where email = '<admin email>' returning user_id;
   ```

6. Open the admin page: it asks for a code, then opens. Your owner login must get "not found"

- **Take an admin away, or a device is lost**: all of it, in this order. A session that already had a code lives on without its device in some
  Auth versions and may add a device of its own, so the devices alone are not enough
  1. Did someone else change the login's email? Note the old one down now: step 2 deletes it. Ask the person if it is right, also when there is no row
     `select email, changed_at from platform.admin_old_emails where user_id = '<admin id>';`
  2. Run this in the SQL editor. It takes the row, the devices and every session at once and works on the next call:

     ```sql
     with gone as materialized (select user_id from identity.user_logins where email = '<admin email>'),
       admin_row as (delete from platform.admins where user_id in (select user_id from gone) returning 1),
       devices as (delete from auth.mfa_factors where user_id in (select user_id from gone) returning 1),
       sessions as (delete from auth.sessions where user_id in (select user_id from gone) returning 1)
     select (select count(*) from gone) as logins, (select count(*) from admin_row) as admin_rows,
            (select count(*) from devices) as devices, (select count(*) from sessions) as sessions;
     ```

     Someone else changed the login's email? Use `where user_id = '<admin id>'` in the first line, with the id from the email about the change.
     `logins` 0: the email or id is wrong and nothing was done. Else run it again until all but `logins` are 0
  3. Someone else changed the login's email? Set it back first, or the code of "Forgot password" goes to them. This also ends their password and
     the codes they asked for. It must say `UPDATE 1`, then `DELETE` with any number:

     ```sql
     update identity.user_logins set email = '<right email, lower case>', password_hash = null, updated_at = now()
      where user_id = '<admin id>';
     delete from identity.email_codes where user_id = '<admin id>';
     ```

  4. Change the password ("Forgot password" in the app). Whoever has the old one could log in and set up a code
  5. Only then, for a lost device, do 4 to 6 of the first list again. In its 4 there must be only the devices you just made
- **In a hurry**: ban the login (its page under Authentication > Users). The door shuts on the next call. Then do the steps above
- **An email "admin: ..., the plan is ..." came** (B681; "admin: every business, ..." for a plan or a switch, B848): every change made on the admin page emails every admin, at most 10 emails a UTC
  day for all of you together, the rest the next day (the log then says `admin_change_emails_full`, once a day). The first one a day about each admin comes at once, 5 of the 10 are kept for these (B852). None of you did it? Ban the login with the email's
  `Admin id` first (search it under Authentication > Users; a thief may have changed the address, and the list there does not show login emails), then look at the history (SQL above): there may be more
  changes than emails. An admin with no login email gets it at `SUPPORT_EMAIL`
- **An email "admin: a login that used this address made a change" came** (B853): for 30 days after an admin's login email changed, the address before it hears of each change that
  login makes, from the same 10 a day. You did not change your login email? Someone has your login: ban it by the `Admin id` in the email, then do the steps above

## Link tokens stay out of Google's request log (B534)

Links in customer emails (estimate, receipt, logo, unsubscribe) and the link of a job (`/j/`, B654) need no login, and Cloud Run logs every full
URL. `bootstrap/logs.tf` leaves these requests out; the API's own line stays, without the token. It comes with
the same plan and apply as the alert above, and does nothing before that. Older lines go after 30 days.

Check by hand on dev, a few minutes after the apply:

1. Open `https://dev.servlex.app/e/test-token` about ten times (an error page is right)
2. Logging > Logs Explorer, last hour: a search for `"test-token"` finds nothing, and
   `jsonPayload.route="/e/:token"` finds the API's own lines. The same with `/j/test-token`
3. Nobody can hide a call behind a link (PowerShell: write `curl.exe`):
   `curl --path-as-is -X POST https://dev.servlex.app/e/../auth/password-logins` (an error is right).
   Logs Explorer with `log_id("run.googleapis.com/requests")` shows Google's line for it
4. Trace > Trace explorer, last hour: open a request to `/e/` and look for `test-token` in its details.
   Google keeps only a sample, so none may show: open the link some more. If the token is there, turn the
   Cloud Trace API off in all three projects (APIs & Services; we don't use it)

## Database migrations (`db-migrate.yml`)

`supabase/migrations` reach a hosted project only through this workflow: in each deploy to `dev`,
before the new version starts (so not while `DEPLOY_ENABLED` is off), or by hand (Actions > Database migrate > Run workflow, branch
`develop`; other branches skip the job). It runs `supabase db push` and then `scripts/db-smoke.mjs`.
Limit the `dev` environment to the `develop` branch (Settings > Environments > dev > Deployment
branches), so no other branch's workflow can read its secrets. The environment holds:

| Name                       | Kind     | Value                                                                           |
| -------------------------- | -------- | ------------------------------------------------------------------------------- |
| `DATABASE_URL`             | secret   | Session pooler url (port 5432) of the `postgres` owner                          |
| `SUPABASE_SECRET_KEY`      | secret   | `sb_secret_...` (smoke check; the API reads its own copy from Secret Manager)   |
| `SUPABASE_ACCESS_TOKEN`    | secret   | Personal access token (checks the Auth hook setting)                            |
| `SUPABASE_URL`             | variable | `https://<ref>.supabase.co`                                                     |
| `SUPABASE_PUBLISHABLE_KEY` | variable | `sb_publishable_...`; the app gets it as `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |

The API's own `DATABASE_URL` is a different url with the same name: login `jovi_api_login` (a
member of `jovi_api` only; each call runs `set local role jovi_api`) through the transaction pooler
(port 6543, ADR 0014), in Secret Manager; migrations and dumps stay on 5432. A new environment
makes that login by hand once, as the owner: `create role jovi_api_login login noinherit password
'...'; grant jovi_api to jovi_api_login;`, then adds the url as a new version of `database-url`.
The API logs its pooler mode at start and warns outside local if it is not `transaction`. Pool
budget (B175): `2 x api.max_instances x api.db_max_connections` (2 for the rollout overlap) must fit
the Supavisor client limit of `supabase_instance_size` (Micro 200); `platform/config.test.ts`
checks every `envs/*.tfvars`.

**Order on a brand-new environment:** the first Infra apply creates the Supabase project and turns
on the Auth hook `identity.custom_access_token_hook`, which only exists after the first Database
migrate run. Until that run, sign-in fails (there are no users yet). If the apply is refused because
the function is missing, run Database migrate, then re-run Infra. The migrate smoke check fails
while the hook is off.

## Backups (B182, B231)

Bucket `<project>-backups` (us-central1, Google; the database is on AWS). Jobs in
`modules/backup/jobs.tf`, code in `scripts/backup`:

| Job (Cloud Run)   | When (UTC)         | Folder and how long it is kept                                     |
| ----------------- | ------------------ | ------------------------------------------------------------------ |
| `backup-frequent` | every 6 hours, :07 | `frequent/` 30 days; dev and prod                                  |
| `backup-daily`    | 03:22              | `daily/` 80 days; once a month `monthly/` 7 years, everyone erased |
| `backup-release`  | before a release   | `release/` 80 days                                                 |
| `backup-files`    | 04:37              | `files/`: photos, receipts, logos, invoices; 75 days after mark    |
| `backup-marks`    | 07:07              | marks the copies on the list in `marks/` (30 days)                 |
| `backup-code`     | Sunday 05:52       | `code/` 180 days, dev's bucket only                                |
| `backup-login`    | by hand            | stores nothing: makes the read-only login and storage key (below)  |

- `daily` and `release` are restored and checked inside the job before they are stored
- **Cost** grows with what is downloaded from Supabase: each database backup is the whole database.
  Supabase Pro includes 250 GB a month. Each daily backup logs what the last 30 days downloaded, as a
  warning from 50 GB. The real number: the organization's Usage page (egress, "Shared Pooler"). At
  100 GB a month or 20 businesses, whichever comes first, move to point-in-time recovery
  (B406). How often: `backup.database_schedule` in `envs/<env>.tfvars`
- Photos have one copy per version, in cold storage. `backup-files` lists the copies whose file is
  gone, `backup-marks` marks them, and the bucket deletes a copy 75 days after its mark
- `backup-files` fails with "files are gone, none marked": very many files left Storage in one night.
  Look there first. If it is right, run it once by hand with `--update-env-vars=MANY_GONE_OK=yes`, then
  run `backup-marks`
- A job can add objects to its own folders and list names. `backup-marks` can't add: it reads its list
  and photo copies, and marks them.
  Only project owners and dev's restore test
  can read a backup (`google_storage_bucket_iam_policy`; don't add rights by hand, the next apply
  removes them). Nothing can be deleted for 30 days; until
  the retention is locked (prod, Edan's call, cannot be undone) an admin could still lift that
- Customer data leaves within 90 days: 80, 7 of Google's soft delete, and a late clean-up. Don't raise
  `daily`, `release` or `keep_gone_files_days`
- The image: after changing a file it copies, run `node scripts/backup/image.mjs --write`. A test
  fails when `envs/*.tfvars` has another tag. `deploy.yml` builds it, the Infra apply waits for it
- `backup-code` clones without a login: once the repo is private it fails until it gets a read-only
  token
- Run one by hand: `gcloud run jobs execute backup-daily --region=us-east1 --project=<project> --wait`

### The backups' own login (B405)

`jovi_backup` can read the whole database and has no right to write to our data (`backup-login` logs
what it checked). Its password is made by Terraform (secret
`backup-db-password`); nobody needs to see it. Until the switch below, the jobs log in as the owner.
Once per environment, dev first, after the Infra apply made the job:

1. Right after that apply run `backup-files` once by hand (command above): the apply also gave it a new
   image. It must pass before you go on
2. Make and check the login:
   `gcloud run jobs execute backup-login --region=us-east1 --project=<project> --wait`
3. The log says the login "is ready": go on to step 4, also when the storage key's check after it fails
   (next section; an empty Storage has no file to try it on). Else nothing changed for the backups. Send the line that starts with `::error::backup login`:
   `gcloud logging read 'resource.labels.job_name="backup-login"' --project=<project> --limit=20 --format='value(textPayload)'`
4. A PR sets `read_only_login = true` in `envs/<env>.tfvars`. After its apply run `backup-daily`
   and `backup-files` once by hand (command above)

- **Undo**: set `read_only_login = false` (and `read_only_storage = false`, which needs it) and apply. The jobs are the owner again
- **New password**: raise `backup.login_password_version`, apply, then run `backup-login` at once. With the
  switch on, every backup (and so every release) fails in between
- **Leaked password**: set a new one as above. That does not end open sessions or cron jobs, so then run
  this in the Supabase SQL editor, and `backup-login` once more (it fails while a cron job is left):

  ```sql
  select pg_terminate_backend(pid) from pg_stat_activity where usename = 'jovi_backup';
  -- Only its owner may remove a cron job, so become it for a moment.
  grant jovi_backup to postgres;
  set role jovi_backup;
  select cron.unschedule(jobid) from cron.job where username = current_user;
  reset role;
  revoke jovi_backup from postgres;
  ```

- **After every restore**: run `backup-login` before the next backup. A backup holds no database logins, and an
  older one holds the hash of an older storage key

### The file backup's own key (B419)

`backup-storage-key` opens reads of job photos, receipts, logos and invoices, by exact path, and nothing
else: no list, no link, no change. Terraform makes it, nobody needs to see it, and the database holds only
its hash. Until the switch below, `backup-files` uses `supabase-secret-key`, which can change and delete.
Once per environment, dev first, after the steps above, the Database migrate and the Infra apply. The
environment needs `supabase_publishable_key` in its tfvars and at least one file in Storage:

1. `gcloud run jobs execute backup-login --region=us-east1 --project=<project> --wait`
   (same job as above: it also stores the key's hash and tries the key on Storage)
2. It fails: the backups are unchanged, the log names the check (command above). If the log says the login
   "is ready", only the key failed, and `read_only_login` may still be turned on
3. It passes and `read_only_login` is `true` (Terraform refuses it otherwise): a one-line PR sets `read_only_storage = true` in `envs/<env>.tfvars`. After its apply run
   `backup-files` once by hand

- **Undo**: set `read_only_storage = false` and apply. The job reads with the secret key again
- **New or leaked key**: raise `backup.storage_key_version`, apply, then run `backup-login` at once: until then
  the old key still works and, with the switch on, `backup-files` fails

## Restore test (`restore-test.yml`)

Monthly (1st, 06:17 UTC) the `start` job dispatches the workflow on `develop`; the `restore` job
downloads the newest backup from dev's bucket (`scripts/backup/fetch.mjs`, identity `backup-reader`,
fails when it is over 26 hours old), restores it into a throwaway `postgres:17` service
(`restore.sh`) and checks migrations, row counts, ledger sums and settlements against its manifest
(`scripts/restore-check.mjs`). The dump is deleted at the end and never uploaded. Run it by hand: Actions > Restore test > Run workflow,
branch `develop`. If dev moves to a new Postgres major, change `PG_MAJOR` and the service image
together. Locally: `pnpm test:restore` (seeded data, needs Postgres 16 + pgTAP like `test:db`).
`restore.sh` ends with
`erased.sh apply`, so every restore test erases listed customers again (`re-erase: <n> erased
again`) and the check's `erased` line proves they hold no personal data and no
open job (B742).

## Restore runbook

For any real restore (Supabase dashboard or a `pg_dump` file, B230, B357). A backup holds
customers erased, members erased (B232), accounts deleted (B323) and businesses closed with their
sole owner's account (B386) after it was taken; the lists inside the backup
(`platform.erased_customers`, `identity.erased_members`, `identity.deleted_accounts`,
`identity.closed_businesses`, ids, times and one yes or no) are as old as the backup. So:

1. Before any restore, export the newest lists folder: from the database being replaced if it
   still answers, else from the newest backup. `scripts/restore/erased.sh export <dir>` writes
   `erased_customers.csv`, `erased_members.csv`, `deleted_accounts.csv` and `closed_businesses.csv`
   (read-only session, PG* env or `DATABASE_URL`)
2. Restore into a new project or database, never over the live one. A bucket backup: download it with
   your own login (`gcloud storage cp gs://<project>-backups/daily/<file> .`) and unpack it:
   `db.dump` is our data, `auth.dump` the logins, both for `pg_restore`. `restore.sh` makes a plain
   Postgres copy to look at or to take lost rows from. The steps for a whole new Supabase project are
   not practiced yet (B404). Files: `files/<bucket>/<path>@<changed at>`, put back without the
   `@...`. Only copies without a custom time: the others were deleted or replaced. If Storage itself
   lost files, look first at when the marks were made
3. First run the pending migrations on the copy (`supabase db push`): a backup from before B386 has
   no `identity.closed_businesses`, so apply fails. A lists folder from before B386 has no
   `closed_businesses.csv`: make it by hand with only the line `business_id,closed_at` (the migration
   fills in older closes). Then apply the lists, erase and close again:
   `scripts/restore/erased.sh apply <db name> <dir>` (as the database owner; prints
   `re-erase: <n> erased again` and writes the count of each kind to `<dir>/re_erase_count`). It
   closes every listed business. One reopened by hand must come off the list: when you reopen it,
   and in the copy and `closed_businesses.csv` before apply. As the database owner (the list is
   append-only):
   `begin; alter table identity.closed_businesses disable trigger refuse_update_delete;
   delete from identity.closed_businesses where business_id = '<id>';
   alter table identity.closed_businesses enable trigger refuse_update_delete; commit;`

   `login_wiped` in `erased_members.csv` (B412) says if that erase also took the person's login
   (name, phone, username, email login, auth phone): `t` when it took the login, as it was their
   last business; `f` when they kept it for another one. The replay follows it, not the copy. Apply
   stops, with nothing changed, on a row the copy does not have when this is empty (an older erase
   the export could not settle) or when the column is missing (a folder from before B412: export
   again if the source still answers, else add `,login_wiped` to the first line and a value to each
   row). It names the user and business ids. To fill in a row, look the person up in the newest
   database you have: a membership in another open business, not removed at `erased_at` (turned off
   counts too), then `f`, else `t`. Use a plain text editor (a spreadsheet changes the times),
   then run apply again. The list holds removed outside techs too (B652): people with no login, always `t`
4. Run the check with the manifest from `dump.sh` in that same `<dir>`:
   `node scripts/restore-check.mjs check <dir>/manifest.json --stored`. It reads `re_erase_count` next
   to `manifest.json` (without a member or account in it, a table with fewer rows than the
   manifest fails); its `erased` line must be ok. New tables from the migrations of step 3 are not in
   the manifest: only those may fail
5. Run the job `backup-login` (B405, B419): the restored database has no backup login and may hold the hash of an
   older storage key
   Then `delete from platform.admins;` in it and add the admins again ("The admin page: who may open it"): the
   backup has admins you took away since, and no 2-step devices, so a password alone could set up a new code (B680)
6. Only then switch over the API and app to the restored database

Once after B386 is deployed, run `select identity.backfill_closed_businesses()` as the database
owner: a delete in flight during the migration can miss its backfill. Safe to run again.

## Leaving Supabase (exit plan)

If price or limits force a move to plain Postgres (`scale-1000.md`, B181), these are the
Supabase-only parts our migrations use (`scripts/db/supabase-only.json`) and what each needs.
Options only: which replacement to use is decided when a move is on the table.

- `auth`: phone code login and the `users`, `identities`, `sessions`, `refresh_tokens` tables, and the admin's
  2-step code with its `mfa_factors` and `mfa_amr_claims` (B680);
  `auth.uid()` and `auth.jwt()` must read our own token (the API's Supabase Auth port has a fake)
- `storage`: the buckets, their files and the `storage.objects` access checks (API Storage port).
  The file backup's read rule needs the setting `storage.operation` and the request headers (B419)
- `pg_cron`: the timer jobs of ADR 0018 (`cron.schedule`, `cron.unschedule` by name, read from
  `cron.job`); load `pg_cron` or run them elsewhere
- `realtime`: the board change feed (`supabase_realtime` publication on `jobs.board_changes`)
- `roles`: create `anon`, `authenticated`, `service_role`, `supabase_auth_admin` and their grants

CI job `exit-plan` (stock `postgres:17`, no secret) runs `scripts/exit-plan.sh` (the stub
`scripts/db/supabase-stub.sql` without pgTAP, then every migration) and `node scripts/exit-plan.mjs`
(fails on a part not on the list, a stale entry, an entry the stub does not make, or a part
without a line here). Locally: `scripts/exit-plan.sh && node scripts/exit-plan.mjs` with the
usual `PG*` variables. A new Supabase-only part needs, in the same PR: an entry in
`supabase-only.json`, a stub line in `supabase-stub.sql` (not for an extension, publication or setting)
and a line here.

## App builds (`eas-build.yml`)

The app is linked to the Expo project `jovi-app` (account `jovi.app`, project id in `apps/mobile/app.json`,
not a secret). `apps/mobile/eas.json` has four profiles, each reading the EAS environment of the
same name for its `EXPO_PUBLIC_*` values (EAS builds on Expo's servers, so GitHub variables never
reach the app):

| Profile       | EAS environment | What it makes                                                  |
| ------------- | --------------- | -------------------------------------------------------------- |
| `development` | development     | Dev build with `expo-dev-client`, installed from a link        |
| `preview`     | preview         | Testers' build: Android APK, iOS ad hoc, installed from a link |
| `testflight`  | preview         | Testers' build for iPhone, sent to TestFlight                  |
| `production`  | production      | Store build (AAB, IPA), build number counted on EAS (`remote`) |

**Two apps** (B630, `apps/mobile/app.config.ts`): `APP_VARIANT` in the profile says which. `dev` (every profile but
`production`, and when not set) is "Servlex Dev", id `app.jovi.mobile.dev`, dark icon. `store` is `app.json`
as it is. The store id `app.jovi.mobile` is a placeholder: settle it with the final name before the first
`production` build, as it can't change after a release. EAS commands run by hand for the store app need
`APP_VARIANT=store` too. EAS keeps signing keys per id, so the dev app's first Android build runs from a computer
(below), and an APK made before B630 stays as a second app: delete it.

Run it by hand: Actions > EAS build > Run workflow, branch `develop`, pick profile and platform. It
only queues the build (`--no-wait`); watch it on expo.dev. GitHub env `dev` holds the secret
`EXPO_TOKEN` (an Expo access token). `production` joins the workflow with the `prod` environment.

Set the app values once per EAS environment (same names as `.env.example`, all public):
`eas env:create --environment preview --name EXPO_PUBLIC_APP_ENV --value dev --visibility plaintext`,
then `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_EMAIL_LOGIN`
(`on` or `off`; the phone app reads it as `on` when not set) and, once the API is
deployed, `EXPO_PUBLIC_API_URL` (https only outside local; the app fails fast otherwise).
For `development` and `preview` these are the dev values: `EXPO_PUBLIC_APP_ENV=dev`,
`EXPO_PUBLIC_API_URL=https://dev.servlex.app`, the dev `SUPABASE_URL` and
`supabase_publishable_key` from `envs/dev.tfvars`. `EXPO_PUBLIC_SUPPORT_EMAIL` (B328) is the same address
as the API's `support_email` there: without it the phone's Help has no Email us. `eas env:list --environment preview` shows them.

What each kind of build needs:

- **Android development or preview**: no paid account. The signing key is made once, from a
  computer (`eas build -p android --profile preview`, answer yes to "generate a new keystore"),
  because CI runs `--non-interactive` and can't create it. EAS keeps the key; after that CI builds
  work and anyone with the link installs the APK
- **iOS development or preview (on a phone)**: a paid Apple Developer Program account ($99 a year).
  Each test iPhone is registered first (`eas device:create`), and the first iOS build runs once
  from a computer (`eas build -p ios --profile preview`) so EAS can make the certificate and
  profile with the Apple login. After that CI builds work; a newly added iPhone needs
  `--refresh-ad-hoc-provisioning-profile` or one more local build
- **TestFlight (`testflight`)**: the same account, no iPhone to register. From a computer, in `apps/mobile`:
  `eas build -p ios --profile testflight --auto-submit` (yes to the certificate, profile, push key and App Store
  Connect key). It makes the app record "Servlex Dev" too. Testers in an **internal** group (people added in Users
  and Access, up to 100) need no Apple review; an **external** group does. A build works for 90 days.
  First sent on 2026-12-26 (`ascAppId` in `eas.json`). Later builds: Actions > EAS build, profile `testflight`, platform `ios`.
  GitHub shows that button only once `eas-build.yml` is on `main`; until then, the command above on a computer
- **What is uploaded**: the repository without the lines of `.easignore`. Expo reads that file instead of
  `.gitignore`, so a new line in `.gitignore` goes there too (a test checks)
- **iOS simulator**: no Apple account, but only on a Mac (not used yet)
- **Store (production)**: Apple as above plus the app record in App Store Connect (TestFlight);
  Google Play Console account ($25 once, identity check can take days) with the app created
  there; the first Android upload to Play is done by hand once, then `eas submit` works
- **Push (B73)** needs the same accounts: an APNs key from Apple and FCM credentials from a
  Firebase project, both uploaded to EAS

## Local checks

```bash
cd infra/terraform
terraform fmt -recursive
terraform -chdir=stack init -backend=false && terraform -chdir=stack validate
tflint --init --config "$PWD/.tflint.hcl" && tflint --recursive --config "$PWD/.tflint.hcl"
```

Lock files in `bootstrap/` and `stack/` hold hashes for linux_amd64, darwin_arm64 and darwin_amd64.
After a provider upgrade run, in both folders,
`terraform providers lock -platform=linux_amd64 -platform=darwin_arm64 -platform=darwin_amd64`.

## Not yet in code (next steps)

- Alert when a backup is missed (B403: the apply identity may not manage alerts yet)
- Custom domain and Cloudflare DNS, Twilio number (A2P 10DLC)
- Migrations CI for staging and prod (dev is done: `db-migrate.yml`)
- Backups in a separate GCP project, so losing a project can't take its backups with it
- Helm chart: only when we move to GKE (stage 3). Cloud Run does not use Helm
