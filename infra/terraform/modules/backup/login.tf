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

# The file backup's own key for Storage, which can only read (B419). Same way: never in Terraform
# state. The job backup-login gives its hash to the database. Whoever has it can download files.
# Spec: agent-os/specs/2026-12-23-0006-backup-files-read-only

ephemeral "random_password" "storage_key" {
  length  = 48
  special = false
}

resource "google_secret_manager_secret" "storage_key" {
  project   = var.project_id
  secret_id = "backup-storage-key"
  labels    = var.labels

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "storage_key" {
  secret                 = google_secret_manager_secret.storage_key.id
  secret_data_wo         = ephemeral.random_password.storage_key.result
  secret_data_wo_version = var.storage_key_version
}
