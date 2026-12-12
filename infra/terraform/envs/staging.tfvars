# Staging: same shape as prod, smaller. Real SMS stays off.
environment              = "staging"
branch                   = "main"
project_id               = "REPLACE-jovi-staging-project-id"
github_wif_pool          = "REPLACE-from-bootstrap-output"
supabase_organization_id = "REPLACE-supabase-org-slug"
site_url                 = "https://staging.REPLACE-domain"

api = {
  min_instances = 0
  max_instances = 2
  sms_provider  = "fake"
}
