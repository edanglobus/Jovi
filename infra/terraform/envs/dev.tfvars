# Dev: cheapest settings. Values here are not secret; secrets live in Secret Manager.
environment              = "dev"
branch                   = "develop"
project_id               = "REPLACE-jovi-dev-project-id"
github_wif_pool          = "REPLACE-from-bootstrap-output"
supabase_organization_id = "REPLACE-supabase-org-slug"
site_url                 = "http://localhost:8081"

api = {
  min_instances       = 0
  max_instances       = 1
  log_level           = "debug"
  sms_provider        = "fake"
  deletion_protection = false
}
