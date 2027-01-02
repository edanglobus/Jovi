# Dev: cheapest settings. Values here are not secret; secrets live in Secret Manager.
environment              = "dev"
branch                   = "develop"
project_id               = "jovi-dev-q4k5"
github_wif_pool          = "projects/8078326484/locations/global/workloadIdentityPools/github"
supabase_organization_id = "cxcaxtzurlhtmxhpzeub"
# Our own address (B129). The API also serves the owner web there (B107, ADR 0021).
custom_domain = "dev.servlex.app"
site_url      = "https://dev.servlex.app"
# Public by design (it ships in the apps); the same value is in the EAS envs and GitHub env dev.
supabase_publishable_key = "sb_publishable_1vohAxUs5HVwCaV_w6tvoA_glwUpsdt"
# The org is on Pro since 2026-12-26. Pro bills a project left on nano as micro, so take micro.
supabase_instance_size = "micro"
# 2: the first applies failed after storing a password, so Supabase and Secret Manager differed.
supabase_password_version = 2

api = {
  min_instances       = 0
  max_instances       = 1
  wake_up_schedule    = "*/5 * * * *" # B1031: the pilot runs here, and a sleeping API took 4.9 s
  log_level           = "debug"
  sms_provider        = "fake"
  push_provider       = "expo"     # B326: Apple's push key is in the Expo project
  storage_provider    = "supabase" # B203: the pilot's photos, logos and invoice PDFs
  deletion_protection = false
  # The web's API base and email links (B125). Same origin as the web (ADR 0021).
  public_api_url = "https://dev.servlex.app"
  # Real email from our own subdomain (B129). Customer emails show the business's name instead.
  email_provider = "resend"
  email_from     = "Servlex <hello@mail.dev.servlex.app>"
  support_email  = "support@servlex.app"
  # 2 x max_instances x this must fit the pooler client limit (platform/config.test.ts checks).
  db_max_connections = 5
  # Each person can turn the Servlex look on for themselves in Appearance (ADR 0028).
  new_look = "choice"
  # Uncomment each line after its secret has a value (infra/README.md, step 4).
  # LIMITS_HMAC_SECRET and RESERVED_NAMES_HMAC_SECRET are required: the API does not start without them.
  secret_env = {
    DATABASE_URL               = "database-url"
    LIMITS_HMAC_SECRET         = "limits-hmac-secret"
    RESERVED_NAMES_HMAC_SECRET = "reserved-names-hmac-secret"
    SUPABASE_SECRET_KEY        = "supabase-secret-key"
    EMAIL_LINK_SECRET          = "email-link-secret"
    GOOGLE_MAPS_API_KEY        = "google-maps-api-key"
    EMAIL_API_KEY              = "email-api-key"
    EXPO_ACCESS_TOKEN          = "expo-access-token"
    # SENTRY_DSN = "sentry-dsn" (no value yet)
  }
}

backup = {
  # Every 6 hours, as on prod: the pilot's real customers are here.
  database_schedule = "7 */6 * * *"
  # The tag is the hash of the image's source files: node scripts/backup/image.mjs --write
  image           = "us-east1-docker.pkg.dev/jovi-prod-q4k5/jovi-api/jovi-backup:src-0c9b984591756788"
  code_repository = "https://github.com/edanglobus/Jovi.git"
  # false: the jobs log in as the owner. true only after backup-login passed here (infra/README.md).
  read_only_login = false
  # false: backup-files reads with the Supabase secret key, which can also change and delete. true only
  # after backup-login passed here (infra/README.md).
  read_only_storage = false
}
