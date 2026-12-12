# Off-site backups: a locked, versioned bucket in another region and another cloud than
# Supabase (AWS us-east-1). The writer can add objects but never delete or overwrite them.
# Plan: agent-os/product/reference/infrastructure.md#backups

resource "google_storage_bucket" "backups" {
  project                     = var.project_id
  name                        = "${var.project_id}-backups"
  location                    = var.location
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false
  labels                      = var.labels

  versioning {
    enabled = true
  }

  # Nothing can be deleted for this long, not even by an admin, once is_locked is true.
  retention_policy {
    retention_period = var.retention_days * 86400
    is_locked        = var.lock_retention
  }

  dynamic "lifecycle_rule" {
    for_each = var.keep_days
    content {
      condition {
        age            = lifecycle_rule.value
        matches_prefix = ["${lifecycle_rule.key}/"]
      }
      action {
        type = "Delete"
      }
    }
  }

  lifecycle_rule {
    condition {
      with_state                 = "ARCHIVED"
      days_since_noncurrent_time = 30
    }
    action {
      type = "Delete"
    }
  }
}

resource "google_service_account" "writer" {
  project      = var.project_id
  account_id   = "backup-writer"
  display_name = "Backup writer (create only)"
}

resource "google_storage_bucket_iam_member" "writer" {
  bucket = google_storage_bucket.backups.name
  role   = "roles/storage.objectCreator"
  member = google_service_account.writer.member
}

resource "google_secret_manager_secret_iam_member" "writer" {
  project   = var.project_id
  secret_id = var.database_url_secret
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.writer.member
}

# Hourly pg_dump job. Created only once its image exists (backup_image set).
resource "google_cloud_run_v2_job" "pg_dump" {
  count = var.backup_image == "" ? 0 : 1

  project             = var.project_id
  name                = "backup-pg-dump"
  location            = var.job_region
  deletion_protection = false
  labels              = var.labels

  template {
    task_count = 1

    template {
      service_account = google_service_account.writer.email
      max_retries     = 2
      timeout         = "1800s"

      containers {
        image = var.backup_image

        env {
          name  = "BACKUP_BUCKET"
          value = google_storage_bucket.backups.name
        }

        env {
          name = "DATABASE_URL"
          value_source {
            secret_key_ref {
              secret  = var.database_url_secret
              version = "latest"
            }
          }
        }
      }
    }
  }
}

resource "google_service_account" "scheduler" {
  count = var.backup_image == "" ? 0 : 1

  project      = var.project_id
  account_id   = "backup-scheduler"
  display_name = "Starts the backup job"
}

resource "google_cloud_run_v2_job_iam_member" "scheduler" {
  count = var.backup_image == "" ? 0 : 1

  project  = var.project_id
  location = var.job_region
  name     = google_cloud_run_v2_job.pg_dump[0].name
  role     = "roles/run.invoker"
  member   = google_service_account.scheduler[0].member
}

resource "google_cloud_scheduler_job" "hourly" {
  count = var.backup_image == "" ? 0 : 1

  project   = var.project_id
  region    = var.job_region
  name      = "backup-pg-dump-hourly"
  schedule  = var.schedule
  time_zone = "Etc/UTC"

  http_target {
    http_method = "POST"
    uri         = "https://run.googleapis.com/v2/projects/${var.project_id}/locations/${var.job_region}/jobs/${google_cloud_run_v2_job.pg_dump[0].name}:run"

    oauth_token {
      service_account_email = google_service_account.scheduler[0].email
    }
  }
}
