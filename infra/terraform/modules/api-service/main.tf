# The API on Cloud Run, its runtime identity and the identity CI deploys with. Terraform owns
# the config; CI only swaps the image, which comes from the shared registry (bootstrap, ADR 0009).

resource "google_service_account" "runtime" {
  project      = var.project_id
  account_id   = "api-runtime"
  display_name = "API runtime (Cloud Run)"
}

# Made in bootstrap, because it also needs read access to the shared image registry, which
# lives in another project (ADR 0009). Everything it may do in this project is granted here.
data "google_service_account" "deployer" {
  project    = var.project_id
  account_id = "api-deployer"
}

resource "google_project_iam_member" "runtime" {
  for_each = toset([
    "roles/cloudtrace.agent",
    "roles/logging.logWriter",
    "roles/monitoring.metricWriter",
  ])

  project = var.project_id
  role    = each.value
  member  = google_service_account.runtime.member
}

resource "google_secret_manager_secret_iam_member" "runtime" {
  for_each = var.secret_env

  project   = var.project_id
  secret_id = each.value
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.runtime.member
}

resource "google_cloud_run_v2_service" "api" {
  project             = var.project_id
  name                = "jovi-api"
  location            = var.region
  ingress             = "INGRESS_TRAFFIC_ALL"
  deletion_protection = var.deletion_protection
  labels              = var.labels

  template {
    service_account                  = google_service_account.runtime.email
    max_instance_request_concurrency = 80
    timeout                          = "30s"

    scaling {
      min_instance_count = var.min_instances
      # Caps DB connections through the Supabase pooler.
      max_instance_count = var.max_instances
    }

    containers {
      image = var.initial_image

      ports {
        container_port = 8080
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
        cpu_idle          = true
        startup_cpu_boost = true
      }

      dynamic "env" {
        for_each = var.env
        content {
          name  = env.key
          value = env.value
        }
      }

      dynamic "env" {
        for_each = var.secret_env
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

      startup_probe {
        http_get {
          path = "/health"
        }
        period_seconds    = 2
        failure_threshold = 15
      }

      liveness_probe {
        http_get {
          path = "/health"
        }
        period_seconds = 30
      }
    }
  }

  lifecycle {
    # CI deploys new images and moves traffic after its test (deploy-env.yml). Everything else
    # is Terraform's.
    ignore_changes = [
      template[0].containers[0].image,
      traffic,
      client,
      client_version,
    ]
  }

  depends_on = [google_secret_manager_secret_iam_member.runtime]
}

# The API is public; every route checks the Supabase JWT itself.
resource "google_cloud_run_v2_service_iam_member" "public" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.api.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# Our own address with a free Google certificate (B129). Google calls this feature preview, so
# prod picks its own way (load balancer or this) before launch.
resource "google_cloud_run_domain_mapping" "custom" {
  # Keyed by name: a new domain is imported next to the old one, which then goes.
  for_each = toset(var.custom_domain == "" ? [] : [var.custom_domain])

  project  = var.project_id
  location = var.region
  name     = each.key

  metadata {
    namespace = var.project_id
  }

  spec {
    route_name = google_cloud_run_v2_service.api.name
  }

  lifecycle {
    # Any change here means delete and create, and CI may not create it (stack/main.tf).
    ignore_changes = [metadata, spec]
  }
}

resource "google_cloud_run_v2_service_iam_member" "deployer" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.api.name
  role     = "roles/run.developer"
  member   = "serviceAccount:${data.google_service_account.deployer.email}"
}

# Deploying a revision means acting as the runtime identity.
resource "google_service_account_iam_member" "deployer_acts_as_runtime" {
  service_account_id = google_service_account.runtime.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${data.google_service_account.deployer.email}"
}

# Only a job in the GitHub environment of the same name, from that environment's branch.
resource "google_service_account_iam_member" "deployer_wif" {
  service_account_id = data.google_service_account.deployer.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${var.github_wif_pool}/attribute.env_ref/${var.environment}:refs/heads/${var.deploy_branch}"
}
