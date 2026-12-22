# Off-site backups: a retention-locked bucket in another region and another cloud than
# Supabase (AWS us-east-1). The jobs (jobs.tf) can add objects but never delete or overwrite them.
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

  # No object versioning: GCS does not allow it together with a retention policy, and the
  # jobs can't overwrite or delete anyway.
  # Nothing can be deleted for this long, not even by an admin, once is_locked is true.
  retention_policy {
    retention_period = var.retention_days * 86400
    is_locked        = var.lock_retention
  }

  # Google's default, said here because keep_days counts on it (B231).
  soft_delete_policy {
    retention_duration_seconds = 604800 # 7 days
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

  # marks.mjs marks a copy (custom time) when its file is gone. A copy without a mark stays.
  lifecycle_rule {
    condition {
      days_since_custom_time = var.keep_gone_files_days
      matches_prefix         = ["files/"]
    }
    action {
      type = "Delete"
    }
  }

  lifecycle {
    prevent_destroy = true
  }
}
