# One-time setup, run by a human with `gcloud auth application-default login`.
# Creates what CI needs before it can run Terraform itself: projects, APIs, a state bucket,
# GitHub OIDC trust (no JSON keys) and two CI identities per environment.
# State lives in google_storage_bucket.bootstrap_state (envs/bootstrap.gcs.tfbackend). The very first
# run starts local and then moves there (infra/README.md).

locals {
  services = [
    "artifactregistry.googleapis.com",
    "billingbudgets.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "cloudscheduler.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "logging.googleapis.com",
    "monitoring.googleapis.com",
    "run.googleapis.com",
    "secretmanager.googleapis.com",
    "serviceusage.googleapis.com",
    "storage.googleapis.com",
    "sts.googleapis.com",
  ]

  env_services = { for pair in setproduct(keys(var.environments), local.services) :
  "${pair[0]}/${pair[1]}" => { env = pair[0], service = pair[1] } }

  # Apply identity: can change anything Terraform owns in its project. Nothing else.
  apply_roles = [
    "roles/cloudscheduler.admin",
    "roles/iam.serviceAccountAdmin",
    "roles/iam.serviceAccountUser",
    "roles/iam.workloadIdentityPoolViewer",
    "roles/resourcemanager.projectIamAdmin",
    "roles/run.admin",
    "roles/secretmanager.admin",
    "roles/serviceusage.serviceUsageConsumer",
    "roles/storage.admin",
  ]

  # Plan identity: read only. Used on pull requests.
  plan_roles = [
    "roles/iam.securityReviewer",
    "roles/secretmanager.viewer",
    "roles/serviceusage.serviceUsageConsumer",
    "roles/viewer",
  ]

  env_apply_roles = { for pair in setproduct(keys(var.environments), local.apply_roles) :
  "${pair[0]}/${pair[1]}" => { env = pair[0], role = pair[1] } }
  env_plan_roles = { for pair in setproduct(keys(var.environments), local.plan_roles) :
  "${pair[0]}/${pair[1]}" => { env = pair[0], role = pair[1] } }

  # WIF lives in the prod project; it trusts only this repo.
  wif_project = var.environments["prod"].project_id
}

resource "google_project" "env" {
  for_each = var.create_projects ? var.environments : {}

  project_id      = each.value.project_id
  name            = "jovi-${each.key}"
  billing_account = var.billing_account_id
  deletion_policy = "PREVENT"
}

resource "google_project_service" "env" {
  for_each = local.env_services

  project            = var.environments[each.value.env].project_id
  service            = each.value.service
  disable_on_destroy = false

  depends_on = [google_project.env]
}

resource "google_billing_budget" "env" {
  for_each = var.environments

  billing_account = var.billing_account_id
  display_name    = "jovi-${each.key} monthly"

  budget_filter {
    # By number: Google stores it that way, so the id would show as a change on every plan.
    projects = ["projects/${var.create_projects ? google_project.env[each.key].number : each.value.project_id}"]
  }

  amount {
    specified_amount {
      currency_code = var.budget_currency
      units         = tostring(each.value.budget_usd)
    }
  }

  # Email alerts go to billing admins at 50%, 90% and 100%.
  dynamic "threshold_rules" {
    for_each = [0.5, 0.9, 1.0]
    content {
      threshold_percent = threshold_rules.value
    }
  }

  depends_on = [google_project_service.env]
}

# Remote state: one versioned bucket per environment, in that environment's project.
resource "google_storage_bucket" "state" {
  for_each = var.environments

  project                     = each.value.project_id
  name                        = "${each.value.project_id}-tfstate"
  location                    = upper(var.region)
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  versioning {
    enabled = true
  }

  lifecycle_rule {
    condition {
      num_newer_versions = 20
      with_state         = "ARCHIVED"
    }
    action {
      type = "Delete"
    }
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.env]
}

# This folder's own state, apart from the state each environment's CI uses. Versioned, so an older
# state can be restored. Edited only by a person; the prod apply identity could reach it too
# (roles/storage.admin on the prod project).
resource "google_storage_bucket" "bootstrap_state" {
  project                     = local.wif_project
  name                        = "${local.wif_project}-bootstrap-state"
  location                    = upper(var.region)
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  versioning {
    enabled = true
  }

  lifecycle_rule {
    condition {
      num_newer_versions = 20
      with_state         = "ARCHIVED"
    }
    action {
      type = "Delete"
    }
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.env]
}

resource "google_iam_workload_identity_pool" "github" {
  project                   = local.wif_project
  workload_identity_pool_id = "github"
  display_name              = "GitHub Actions"

  depends_on = [google_project_service.env]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  project                            = local.wif_project
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github-oidc"
  display_name                       = "GitHub OIDC"

  attribute_mapping = {
    "google.subject"       = "assertion.sub"
    "attribute.repository" = "assertion.repository"
    "attribute.ref"        = "assertion.ref"
    # "<environment>:<ref>", e.g. "prod:refs/heads/main". A job gets an identity only in the right
    # GitHub environment AND from the right branch, whatever the environment's settings say.
    "attribute.env_ref" = "has(assertion.environment) ? assertion.environment + ':' + assertion.ref : 'none'"
    # "yes" only for pull request plans from the Infra workflow itself.
    "attribute.pr_plan" = "assertion.event_name == 'pull_request' && assertion.workflow_ref.startsWith('${var.github_repository}/.github/workflows/infra.yml@') ? 'yes' : 'no'"
    # The branch, only for jobs in environment "build" of the Deploy workflow itself. Images are
    # reused by code hash, so no other workflow may push one.
    "attribute.image_build" = "has(assertion.environment) && assertion.environment == 'build' && assertion.workflow_ref.startsWith('${var.github_repository}/.github/workflows/deploy.yml@') ? assertion.ref : 'none'"
  }

  # Tokens from any other repo or owner are refused.
  attribute_condition = "assertion.repository_id == '${var.github_repository_id}' && assertion.repository_owner_id == '${var.github_owner_id}'"

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account" "tf_apply" {
  for_each = var.environments

  project      = each.value.project_id
  account_id   = "tf-apply"
  display_name = "Terraform apply (CI, ${each.key})"

  depends_on = [google_project_service.env]
}

resource "google_service_account" "tf_plan" {
  for_each = var.environments

  project      = each.value.project_id
  account_id   = "tf-plan"
  display_name = "Terraform plan (CI pull requests, ${each.key})"

  depends_on = [google_project_service.env]
}

resource "google_project_iam_member" "tf_apply" {
  for_each = local.env_apply_roles

  project = var.environments[each.value.env].project_id
  role    = each.value.role
  member  = google_service_account.tf_apply[each.value.env].member
}

resource "google_project_iam_member" "tf_plan" {
  for_each = local.env_plan_roles

  project = var.environments[each.value.env].project_id
  role    = each.value.role
  member  = google_service_account.tf_plan[each.value.env].member
}

# Apply writes state. Plan only reads it (plans run with -lock=false), so a plan job can never
# change or delete state.
resource "google_storage_bucket_iam_member" "state_apply" {
  for_each = var.environments

  bucket = google_storage_bucket.state[each.key].name
  role   = "roles/storage.objectAdmin"
  member = google_service_account.tf_apply[each.key].member
}

resource "google_storage_bucket_iam_member" "state_plan" {
  for_each = var.environments

  bucket = google_storage_bucket.state[each.key].name
  role   = "roles/storage.objectViewer"
  member = google_service_account.tf_plan[each.key].member
}

# Apply: only a job in GitHub environment "<env>" running from that env's branch.
# The environment's protection rules (a required reviewer on prod) gate every change.
resource "google_service_account_iam_member" "tf_apply_wif" {
  for_each = var.environments

  service_account_id = google_service_account.tf_apply[each.key].name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.env_ref/${each.key}:refs/heads/${each.value.branch}"
}

# Plan after merge: a job in environment "<env>-plan" from that env's branch.
resource "google_service_account_iam_member" "tf_plan_wif" {
  for_each = var.environments

  service_account_id = google_service_account.tf_plan[each.key].name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.env_ref/${each.key}-plan:refs/heads/${each.value.branch}"
}

# Pull request plans: dev only, and only from the Infra workflow. Staging and prod are planned
# after merge, so their details never show in a public PR log.
resource "google_service_account_iam_member" "tf_plan_pr_wif" {
  service_account_id = google_service_account.tf_plan["dev"].name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.pr_plan/yes"
}

# ---- API images: built once, promoted dev -> staging -> prod (decisions/0009) ----
# One registry for all environments, in the prod project like the GitHub trust, so prod never
# depends on a lower environment's project.

resource "google_artifact_registry_repository" "api_images" {
  project       = local.wif_project
  location      = var.region
  repository_id = "jovi-api"
  format        = "DOCKER"
  description   = "API images, tagged code-<git tree>. Built once, deployed to every environment."

  # A tag always means the same image, so "the image for this code" can't change under us.
  docker_config {
    immutable_tags = true
  }

  # Images that reached prod stay for rollbacks; the rest expire.
  cleanup_policies {
    id     = "keep-released"
    action = "KEEP"
    condition {
      tag_state    = "TAGGED"
      tag_prefixes = ["release-"]
    }
  }

  cleanup_policies {
    id     = "keep-recent"
    action = "KEEP"
    most_recent_versions {
      keep_count = 30
    }
  }

  cleanup_policies {
    id     = "delete-old"
    action = "DELETE"
    condition {
      older_than = "7776000s" # 90 days
    }
  }

  depends_on = [google_project_service.env]
}

# The only identity that may push images. Deployers only deploy.
resource "google_service_account" "image_builder" {
  project      = local.wif_project
  account_id   = "image-builder"
  display_name = "API image builder (CI)"

  depends_on = [google_project_service.env]
}

resource "google_artifact_registry_repository_iam_member" "image_builder" {
  project    = local.wif_project
  location   = var.region
  repository = google_artifact_registry_repository.api_images.name
  role       = "roles/artifactregistry.writer"
  member     = google_service_account.image_builder.member
}

# Only the Deploy workflow, in GitHub environment "build", from develop or main. develop builds
# the images prod runs, so develop needs the same protection as main.
resource "google_service_account_iam_member" "image_builder_wif" {
  for_each = toset(distinct([for env in var.environments : env.branch]))

  service_account_id = google_service_account.image_builder.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.image_build/refs/heads/${each.value}"
}

# Deploys the API in its environment (rights in that project come from the stack). Made here
# so it can read the shared registry: gcloud run deploy checks the image as the caller too.
resource "google_service_account" "api_deployer" {
  for_each = var.environments

  project      = each.value.project_id
  account_id   = "api-deployer"
  display_name = "API deployer (CI, ${each.key})"

  depends_on = [google_project_service.env]
}

resource "google_artifact_registry_repository_iam_member" "api_deployer" {
  for_each = var.environments

  project    = local.wif_project
  location   = var.region
  repository = google_artifact_registry_repository.api_images.name
  role       = "roles/artifactregistry.reader"
  member     = google_service_account.api_deployer[each.key].member
}

# Terraform apply changes the API's env, which makes a new revision with the image already
# running, and Cloud Run checks the caller may read that image (B107 apply failed without it).
resource "google_artifact_registry_repository_iam_member" "tf_apply" {
  for_each = var.environments

  project    = local.wif_project
  location   = var.region
  repository = google_artifact_registry_repository.api_images.name
  role       = "roles/artifactregistry.reader"
  member     = google_service_account.tf_apply[each.key].member
}

data "google_project" "env" {
  for_each = var.environments

  project_id = each.value.project_id

  depends_on = [google_project.env]
}

# Cloud Run pulls images as its service agent in each environment's project.
resource "google_artifact_registry_repository_iam_member" "cloud_run_pull" {
  for_each = var.environments

  project    = local.wif_project
  location   = var.region
  repository = google_artifact_registry_repository.api_images.name
  role       = "roles/artifactregistry.reader"
  member     = "serviceAccount:service-${data.google_project.env[each.key].number}@serverless-robot-prod.iam.gserviceaccount.com"

  depends_on = [google_project_service.env]
}
