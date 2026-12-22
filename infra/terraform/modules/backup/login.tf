# Password of the backups' own login, which can only read (B405). Made here and written straight to
# Secret Manager, never stored in Terraform state (write-only argument). The job backup-login gives
# it to the database. Spec: agent-os/specs/2026-12-22-2102-backup-read-only-login

ephemeral "random_password" "login" {
  length  = 32
  special = false
}

resource "google_secret_manager_secret" "login_password" {
  project   = var.project_id
  secret_id = "backup-db-password"
  labels    = var.labels

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "login_password" {
  secret                 = google_secret_manager_secret.login_password.id
  secret_data_wo         = ephemeral.random_password.login.result
  secret_data_wo_version = var.login_password_version
}
