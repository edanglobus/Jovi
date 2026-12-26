# Prod: changes only through a PR into main and an approved apply.
environment              = "prod"
branch                   = "main"
project_id               = "jovi-prod-q4k5"
github_wif_pool          = "projects/8078326484/locations/global/workloadIdentityPools/github"
supabase_organization_id = "REPLACE-supabase-org-slug"
site_url                 = "https://app.REPLACE-domain"
# Required too: the API does not start without it (storage_provider below).
# supabase_publishable_key = "sb_publishable_..."

api = {
  min_instances = 0
  max_instances = 3
  sms_provider  = "fake" # "twilio" once the adapter and its secret exist
  # The API does not start here with a fake email or push.
  push_provider    = "expo"
  email_provider   = "resend"
  storage_provider = "supabase"
  email_from       = "Servlex <hello@mail.REPLACE-domain>"
  public_api_url   = "https://REPLACE-domain"
  support_email    = "support@REPLACE-domain"
  # 2 x max_instances x this must fit the pooler client limit (platform/config.test.ts checks).
  db_max_connections = 5
  # Uncomment each line after its secret has a value (infra/README.md, step 4).
  # LIMITS_HMAC_SECRET, RESERVED_NAMES_HMAC_SECRET and GOOGLE_MAPS_API_KEY are required: the API
  # does not start without them.
  # secret_env = {
  #   DATABASE_URL               = "database-url"
  #   SENTRY_DSN                 = "sentry-dsn"
  #   LIMITS_HMAC_SECRET         = "limits-hmac-secret"
  #   RESERVED_NAMES_HMAC_SECRET = "reserved-names-hmac-secret"
  #   SUPABASE_SECRET_KEY        = "supabase-secret-key"
  #   EMAIL_API_KEY              = "email-api-key"
  #   EMAIL_LINK_SECRET          = "email-link-secret"
  #   EXPO_ACCESS_TOKEN          = "expo-access-token"
  #   GOOGLE_MAPS_API_KEY        = "google-maps-api-key"
  # }
}

backup = {
  # Every 6 hours (Edan, 2026-12-22). Each run downloads the whole database.
  database_schedule = "7 */6 * * *"
  # Turn on only after the first restore test passes. Locking cannot be undone.
  lock_retention = false
  # false: the jobs log in as the owner. true only after backup-login passed here (infra/README.md).
  read_only_login = false
  # false: backup-files reads with the Supabase secret key, which can also change and delete. true only
  # after backup-login passed here (infra/README.md).
  read_only_storage = false
  # A prod release stops without a backup (deploy-env.yml). Uncomment once supabase-secret-key has a
  # value: Cloud Run refuses a job whose secret is empty. Same tag rule as in dev.tfvars.
  # image = "us-east1-docker.pkg.dev/jovi-prod-q4k5/jovi-api/jovi-backup:src-0c9b984591756788"
}
