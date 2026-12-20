# Dev: cheapest settings. Values here are not secret; secrets live in Secret Manager.
environment              = "dev"
branch                   = "develop"
project_id               = "jovi-dev-q4k5"
github_wif_pool          = "projects/8078326484/locations/global/workloadIdentityPools/github"
supabase_organization_id = "cxcaxtzurlhtmxhpzeub"
site_url                 = "http://localhost:8081"
# Free Supabase org: it picks the size itself and refuses an explicit one (402 entitlement_required).
supabase_instance_size = null
# 2: the first applies failed after storing a password, so Supabase and Secret Manager differed.
supabase_password_version = 2

api = {
  min_instances       = 0
  max_instances       = 1
  log_level           = "debug"
  sms_provider        = "fake"
  deletion_protection = false
  # 2 x max_instances x this must fit the pooler client limit (platform/config.test.ts checks).
  db_max_connections = 5
  # Uncomment each line after its secret has a value (infra/README.md, step 4).
  # LIMITS_HMAC_SECRET and RESERVED_NAMES_HMAC_SECRET are required: the API does not start without them.
  secret_env = {
    DATABASE_URL               = "database-url"
    LIMITS_HMAC_SECRET         = "limits-hmac-secret"
    RESERVED_NAMES_HMAC_SECRET = "reserved-names-hmac-secret"
    SUPABASE_SECRET_KEY        = "supabase-secret-key"
    EMAIL_LINK_SECRET          = "email-link-secret"
    # SENTRY_DSN    = "sentry-dsn"    (no value yet)
    # EMAIL_API_KEY = "email-api-key" (B129 adds the value)
  }
}
