# Staging: same shape as prod, smaller. Real SMS stays off.
environment              = "staging"
branch                   = "main"
project_id               = "jovi-staging-q4k5"
github_wif_pool          = "projects/8078326484/locations/global/workloadIdentityPools/github"
supabase_organization_id = "REPLACE-supabase-org-slug"
site_url                 = "https://staging.REPLACE-domain"
# Required too: the API does not start without it (storage_provider below).
# supabase_publishable_key = "sb_publishable_..."

api = {
  min_instances = 0
  max_instances = 2
  sms_provider  = "fake"
  # The API does not start here with a fake email or push.
  push_provider    = "expo"
  email_provider   = "resend"
  storage_provider = "supabase"
  email_from       = "Servlex <hello@mail.REPLACE-domain>"
  public_api_url   = "https://staging.REPLACE-domain"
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
