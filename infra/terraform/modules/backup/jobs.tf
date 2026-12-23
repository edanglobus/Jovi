# The backup jobs (B182): one image, one job per kind, each identity with only what its job needs.
# Made only when the image is set (envs/<env>.tfvars). Spec: agent-os/specs/2026-12-22-1935-off-site-backups

locals {
  database_env = {
    PGHOST     = var.database.host
    PGPORT     = "5432" # session pooler: pg_dump needs one session for its snapshot
    PGUSER     = var.read_only_login ? var.database.read_only_user : var.database.user
    PGDATABASE = "postgres"
    PGSSLMODE  = "require"
  }
  database_secrets = {
    PGPASSWORD = var.read_only_login ? google_secret_manager_secret.login_password.secret_id : var.database.password_secret
  }

  # /tmp is memory in Cloud Run: it holds the dump and, for daily and release, the restored copy.
  jobs = var.backup_image == "" ? {} : merge(
    {
      daily = {
        schedule = "22 3 * * *", identity = "db", memory = "2Gi"
        env      = local.database_env, secrets = local.database_secrets
      }
      # Started by the release workflow, never by a clock.
      release = {
        schedule = null, identity = "db", memory = "2Gi"
        env      = local.database_env, secrets = local.database_secrets
      }
      files = {
        schedule = "37 4 * * *", identity = "files", memory = "1Gi"
        env = merge(
          local.database_env,
          { SUPABASE_URL = var.supabase_url },
          var.read_only_storage ? { SUPABASE_PUBLISHABLE_KEY = var.supabase_publishable_key } : {},
        )
        secrets = merge(
          local.database_secrets,
          var.read_only_storage ? { BACKUP_STORAGE_KEY = google_secret_manager_secret.storage_key.secret_id } : { SUPABASE_SECRET_KEY = var.supabase_secret_key_secret },
        )
      }
      # After files, also when that was tried twice (an hour each).
      marks = {
        schedule = "7 7 * * *", identity = "marks", memory = "1Gi"
        env      = {}, secrets = {}
      }
      # Makes and checks the read-only login and the storage key (login.tf). Started by a person, never by a clock.
      login = {
        schedule = null, identity = "login", memory = "1Gi"
        env = merge(local.database_env, {
          PGUSER                   = var.database.user
          BACKUP_PGUSER            = var.database.read_only_user
          SUPABASE_URL             = var.supabase_url
          SUPABASE_PUBLISHABLE_KEY = var.supabase_publishable_key
        })
        secrets = {
          PGPASSWORD         = var.database.password_secret
          BACKUP_PGPASSWORD  = google_secret_manager_secret.login_password.secret_id
          BACKUP_STORAGE_KEY = google_secret_manager_secret.storage_key.secret_id
        }
      }
    },
    var.database_schedule == "" ? {} : {
      frequent = {
        schedule = var.database_schedule, identity = "db", memory = "1Gi"
        env      = local.database_env, secrets = local.database_secrets
      }
    },
    var.code_repository == "" ? {} : {
      code = {
        schedule = "52 5 * * 0", identity = "code", memory = "1Gi"
        env      = { CODE_REPOSITORY = var.code_repository }, secrets = {}
      }
    },
  )

  scheduled = { for name, job in local.jobs : name => job if job.schedule != null }

  objects = "projects/_/buckets/${google_storage_bucket.backups.name}/objects"

  # Which identity may add to which folders. The marks job adds nothing.
  writes_to = {
    db    = ["frequent", "daily", "release", "monthly"]
    files = ["files", "marks"]
    code  = ["code"]
  }

  # Which identity may read which secret. With read_only_login on, only `login` reads the owner's password.
  # With read_only_storage on, no backup identity reads the Supabase secret key.
  secret_access = merge(
    { for name in ["db", "files"] : "${name}-password" => { identity = name, secret = local.database_secrets.PGPASSWORD } },
    { files-storage-key = { identity = "files", secret = var.read_only_storage ? google_secret_manager_secret.storage_key.secret_id : var.supabase_secret_key_secret } },
    {
      login-owner-password = { identity = "login", secret = var.database.password_secret }
      login-new-password   = { identity = "login", secret = google_secret_manager_secret.login_password.secret_id }
      login-storage-key    = { identity = "login", secret = google_secret_manager_secret.storage_key.secret_id }
    },
  )
}

resource "google_service_account" "job" {
  for_each = {
    db    = "Backup: database (create only)"
    files = "Backup: files (create only)"
    code  = "Backup: code (create only)"
    marks = "Backup: marks copies of deleted files"
    login = "Backup: makes the read-only login"
  }

  project      = var.project_id
  account_id   = "backup-${each.key}"
  display_name = each.value
}

# The whole list of who may do what on the bucket. Authoritative on purpose: a new bucket lets every
# project viewer read objects, and the plan identity of pull requests is one.
# Jobs create and list names. No read, no overwrite, no delete: a stolen job identity can't take or
# destroy a backup. The marks job is apart: it may date photo copies, and a date in the past would
# get them deleted early. So it has no secret, and can read only its list and photo copies.
# Accepted: a stolen files identity could list every copy for marking. The date is then that day, so
# there are 75 days to notice, and the next good list renews the marks.
data "google_iam_policy" "bucket" {
  dynamic "binding" {
    for_each = local.writes_to
    content {
      role    = "roles/storage.objectCreator"
      members = [google_service_account.job[binding.key].member]
      condition {
        title = "own-folders-only"
        expression = join(" || ", [
          for folder in binding.value : "resource.name.startsWith(\"${local.objects}/${folder}/\")"
        ])
      }
    }
  }

  # Names only. Viewers keep it so a Terraform plan can read the bucket's settings.
  binding {
    role    = "roles/storage.legacyBucketReader"
    members = concat([for name, account in google_service_account.job : account.member if name != "login"], ["projectViewer:${var.project_id}"])
  }

  binding {
    role    = "roles/storage.legacyBucketOwner"
    members = ["projectOwner:${var.project_id}"]
  }

  # Reads and edits, but can't delete or replace.
  binding {
    role    = "roles/storage.legacyObjectOwner"
    members = [google_service_account.job["marks"].member]
    condition {
      title      = "files-only"
      expression = "resource.name.startsWith(\"${local.objects}/files/\")"
    }
  }

  binding {
    role    = "roles/storage.legacyObjectReader"
    members = [google_service_account.job["marks"].member]
    condition {
      title      = "marks-only"
      expression = "resource.name.startsWith(\"${local.objects}/marks/\")"
    }
  }

  # Read backups: the owner (a person, for a real restore) and the restore test.
  binding {
    role    = "roles/storage.objectViewer"
    members = concat(["projectOwner:${var.project_id}"], google_service_account.reader[*].member)
  }
}

resource "google_storage_bucket_iam_policy" "backups" {
  bucket      = google_storage_bucket.backups.name
  policy_data = data.google_iam_policy.bucket.policy_data
}

resource "google_secret_manager_secret_iam_member" "job" {
  for_each = local.secret_access

  project   = var.project_id
  secret_id = each.value.secret
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.job[each.value.identity].member

  # On a switch of the login or the storage key the job gets its new secret before the right on the old one goes.
  lifecycle {
    create_before_destroy = true
  }
}

resource "google_cloud_run_v2_job" "this" {
  for_each = local.jobs

  project             = var.project_id
  name                = "backup-${each.key}"
  location            = var.job_region
  deletion_protection = var.deletion_protection
  labels              = var.labels

  template {
    task_count = 1

    template {
      service_account = google_service_account.job[each.value.identity].email
      # login: a second try sends wrong passwords again, and the pooler may then block the user.
      max_retries = each.key == "login" ? 0 : 1
      timeout     = "3600s"

      containers {
        image = var.backup_image
        args  = [each.key]

        resources {
          limits = {
            cpu    = "1"
            memory = each.value.memory
          }
        }

        dynamic "env" {
          for_each = merge(each.value.env, { BACKUP_BUCKET = google_storage_bucket.backups.name })
          content {
            name  = env.key
            value = env.value
          }
        }

        dynamic "env" {
          for_each = each.value.secrets
          content {
            name = env.key
            value_source {
              secret_key_ref {
                secret  = env.value
                version = "latest"
              }
            }
          }
        }
      }
    }
  }

  # The version too: Cloud Run refuses a job whose secret is empty.
  depends_on = [
    google_secret_manager_secret_iam_member.job,
    google_secret_manager_secret_version.login_password,
    google_secret_manager_secret_version.storage_key,
    google_storage_bucket_iam_policy.backups,
  ]
}

resource "google_service_account" "scheduler" {
  project      = var.project_id
  account_id   = "backup-scheduler"
  display_name = "Starts the backup jobs"
}

resource "google_cloud_run_v2_job_iam_member" "scheduler" {
  for_each = local.scheduled

  project  = var.project_id
  location = var.job_region
  name     = google_cloud_run_v2_job.this[each.key].name
  role     = "roles/run.invoker"
  member   = google_service_account.scheduler.member
}

resource "google_cloud_scheduler_job" "this" {
  for_each = local.scheduled

  project   = var.project_id
  region    = var.job_region
  name      = "backup-${each.key}"
  schedule  = each.value.schedule
  time_zone = "Etc/UTC"

  http_target {
    http_method = "POST"
    uri         = "https://run.googleapis.com/v2/projects/${var.project_id}/locations/${var.job_region}/jobs/${google_cloud_run_v2_job.this[each.key].name}:run"

    oauth_token {
      service_account_email = google_service_account.scheduler.email
    }
  }

  depends_on = [google_cloud_run_v2_job_iam_member.scheduler]
}

# The release workflow may start the release backup and see how it went, nothing more.
resource "google_cloud_run_v2_job_iam_member" "deployer" {
  for_each = { for name, job in local.jobs : name => job if name == "release" }

  project  = var.project_id
  location = var.job_region
  name     = google_cloud_run_v2_job.this[each.key].name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${var.deployer_email}"
}

resource "google_project_iam_member" "deployer_sees_runs" {
  project = var.project_id
  role    = "roles/run.viewer"
  member  = "serviceAccount:${var.deployer_email}"
}

# Reads backups for the monthly restore test in GitHub (restore-test.yml), only where that runs.
resource "google_service_account" "reader" {
  count = var.reader_principal == "" ? 0 : 1

  project      = var.project_id
  account_id   = "backup-reader"
  display_name = "Backup reader (restore test)"
}

resource "google_service_account_iam_member" "reader_wif" {
  count = var.reader_principal == "" ? 0 : 1

  service_account_id = google_service_account.reader[0].name
  role               = "roles/iam.workloadIdentityUser"
  member             = var.reader_principal
}
