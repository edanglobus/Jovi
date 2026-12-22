# One Supabase project per environment. The DB password is made here, written straight to
# Supabase and Secret Manager, and never stored in Terraform state (write-only arguments).
# Plan tier (Pro for prod) is set on the Supabase organization, not here.

ephemeral "random_password" "db" {
  length  = 32
  special = false
}

resource "supabase_project" "this" {
  organization_id = var.organization_id
  name            = var.name
  region          = var.region
  instance_size   = var.instance_size

  database_password_wo         = ephemeral.random_password.db.result
  database_password_wo_version = var.password_version

  lifecycle {
    prevent_destroy = true
  }
}

resource "google_secret_manager_secret" "db_password" {
  project   = var.gcp_project_id
  secret_id = "supabase-db-password"
  labels    = var.labels

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "db_password" {
  secret                 = google_secret_manager_secret.db_password.id
  secret_data_wo         = ephemeral.random_password.db.result
  secret_data_wo_version = var.password_version
}

resource "supabase_settings" "this" {
  project_ref = supabase_project.this.id

  # Phone + SMS code login (spec 8.6). 1-hour access token, rotating refresh token.
  # The Twilio SMS settings are added once the A2P 10DLC number exists.
  auth = jsonencode({
    site_url                              = var.site_url
    external_phone_enabled                = true
    jwt_exp                               = 3600
    refresh_token_rotation_enabled        = true
    security_refresh_token_reuse_interval = 10
    sms_otp_exp                           = 300
    sms_otp_length                        = 6
    # Puts businesses and permissions in every token (B04). Needs migration 20261212191500 first.
    hook_custom_access_token_enabled = true
    hook_custom_access_token_uri     = "pg-functions://postgres/identity/custom_access_token_hook"
  })

  api = jsonencode({
    db_schema            = "public,graphql_public"
    db_extra_search_path = "public,extensions"
    max_rows             = 1000
  })
}

# Only its host is used; the answer holds a placeholder instead of the password.
data "supabase_pooler" "this" {
  project_ref = supabase_project.this.id
}
