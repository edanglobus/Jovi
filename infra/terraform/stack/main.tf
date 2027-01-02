# Everything one environment needs. The same code runs for dev, staging and prod;
# only envs/<env>.tfvars differs, so environments cannot drift apart.

locals {
  # Secret containers. Values are added by hand once (infra/README.md), never in code.
  secret_names = [
    "database-url",        # pooled (Supavisor, transaction mode) for the API
    "database-url-direct", # direct, for pg_dump and migrations
    "sentry-dsn",
    "supabase-service-role-key",
    "supabase-secret-key",        # sb_secret_..., the API mints sessions after an SMS code (B42)
    "limits-hmac-secret",         # HMAC key of the SMS code limits (B42)
    "reserved-names-hmac-secret", # HMAC key of used usernames (B37), never rotated
    "twilio-auth-token",
    "email-api-key",       # re_..., Resend key for customer email (B129 adds the value)
    "email-link-secret",   # keys the email unsubscribe links (B125; B129 adds the value)
    "google-maps-api-key", # Places API (New) only, server side (B82, ADR 0019)
    "expo-access-token",   # Expo push access token (B73; B326 adds the value)
  ]
}

# Dev's Maps key secret was made by hand with its value first (2026-12-21), so Terraform adopts it
# instead of creating it. Staging and prod get the container from Terraform as usual.
import {
  for_each = var.environment == "dev" ? toset(["google-maps-api-key"]) : toset([])
  to       = module.secrets.google_secret_manager_secret.this[each.key]
  id       = "projects/${var.project_id}/secrets/${each.key}"
}

module "secrets" {
  source = "../modules/secrets"

  project_id = var.project_id
  names      = local.secret_names
}

module "supabase" {
  source = "../modules/supabase-project"

  organization_id = var.supabase_organization_id
  name            = "jovi-${var.environment}"
  instance_size   = var.supabase_instance_size
  # Bump to send a new DB password to Supabase and Secret Manager together.
  password_version = var.supabase_password_version
  site_url         = var.site_url
  gcp_project_id   = var.project_id
}

module "api" {
  source = "../modules/api-service"

  project_id          = var.project_id
  region              = var.region
  environment         = var.environment
  github_wif_pool     = var.github_wif_pool
  deploy_branch       = var.branch
  min_instances       = var.api.min_instances
  wake_up_schedule    = var.api.wake_up_schedule
  max_instances       = var.api.max_instances
  deletion_protection = var.api.deletion_protection
  custom_domain       = var.custom_domain

  env = {
    NODE_ENV       = "production"
    APP_ENV        = var.environment
    LOG_LEVEL      = var.api.log_level
    GCP_PROJECT_ID = var.project_id
    SMS_PROVIDER   = var.api.sms_provider
    PUSH_PROVIDER  = var.api.push_provider
    EMAIL_PROVIDER = var.api.email_provider
    EMAIL_FROM     = var.api.email_from
    SUPABASE_URL   = module.supabase.api_url
    # Photos, logos and invoice PDFs (B203).
    STORAGE_PROVIDER = var.api.storage_provider
    # Public by design (RLS protects data). The owner web reads it from /config.json (B107), and
    # the storage links use it.
    SUPABASE_PUBLISHABLE_KEY = var.supabase_publishable_key
    # The web's "Stay logged in" box (B118): on only after the GoTrue hand check on this env.
    WEB_STAY_LOGGED_IN = var.api.web_stay_logged_in
    # The Servlex look on the web (ADR 0028): off, choice or on.
    NEW_LOOK = var.api.new_look
    # The app's page in each store, for the join page buttons (B478). Empty: no button.
    APP_STORE_URL  = var.api.app_store_url
    PLAY_STORE_URL = var.api.play_store_url
    # Public https base of the API: email unsubscribe links point here (B125).
    PUBLIC_API_URL = var.api.public_api_url
    # Where help-screen feedback is emailed (B327). Required with resend.
    SUPPORT_EMAIL = var.api.support_email

    # Leaked-password check for new passwords (B132): free, no key, every cloud env.
    LEAKED_PASSWORDS_PROVIDER = "pwnedpasswords"

    # Cloud Run alone appends one X-Forwarded-For entry; 2 once a load balancer sits in front.
    TRUSTED_PROXY_COUNT = tostring(var.api.trusted_proxy_count)

    # Pool size per instance; the API connects through the transaction pooler (port 6543).
    DB_MAX_CONNECTIONS = tostring(var.api.db_max_connections)

    # Broad caps per minute on every /v1 and /auth call (B178).
    RATE_LIMIT_USER_PER_MINUTE = tostring(var.api.rate_limit_user_per_minute)
    RATE_LIMIT_IP_PER_MINUTE   = tostring(var.api.rate_limit_ip_per_minute)
  }

  secret_env = { for env_name, secret in var.api.secret_env : env_name => module.secrets.ids[secret] }
}

# A person makes the mapping by hand, then Terraform adopts it: only a verified owner of the domain
# may create one, and Search Console refuses service accounts as owners (Google bug, 2026).
# No mapping yet: the plan fails (infra/README.md, "Own domain"). Keep this block, later runs skip it.
import {
  for_each = toset(var.custom_domain == "" ? [] : [var.custom_domain])
  to       = module.api.google_cloud_run_domain_mapping.custom[each.key]
  id       = "locations/${var.region}/namespaces/${var.project_id}/domainmappings/${each.key}"
}

module "backup" {
  source = "../modules/backup"

  project_id     = var.project_id
  job_region     = var.region
  lock_retention = var.backup.lock_retention
  backup_image   = var.backup.image
  database = {
    host            = module.supabase.session_pooler_host
    user            = "postgres.${module.supabase.project_ref}"
    password_secret = module.supabase.db_password_secret
    read_only_user  = "jovi_backup.${module.supabase.project_ref}"
  }
  read_only_login            = var.backup.read_only_login
  login_password_version     = var.backup.login_password_version
  supabase_url               = module.supabase.api_url
  supabase_secret_key_secret = module.secrets.ids["supabase-secret-key"]
  supabase_publishable_key   = var.supabase_publishable_key
  read_only_storage          = var.backup.read_only_storage
  storage_key_version        = var.backup.storage_key_version
  code_repository            = var.backup.code_repository
  database_schedule          = var.backup.database_schedule
  deployer_email             = module.api.deployer_email
  # The restore test runs in GitHub on dev data only. Prod backups are tested inside prod: the
  # daily job restores its own.
  reader_principal    = var.environment == "dev" ? "principalSet://iam.googleapis.com/${var.github_wif_pool}/attribute.env_ref/dev:refs/heads/${var.branch}" : ""
  deletion_protection = var.environment == "prod"
}
