# One-time setup, run by a human with `gcloud auth application-default login`.
# Creates what CI needs before it can run Terraform itself: projects, APIs, a state bucket,
# GitHub OIDC trust (no JSON keys) and two CI identities per environment.
# State stays local (bootstrap.tfstate is git-ignored): keep a copy in a password manager.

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
    "roles/artifactregistry.admin",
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
    projects = ["projects/${each.value.project_id}"]
  }

  amount {
    specified_amount {
      currency_code = "USD"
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
    "google.subject"        = "assertion.sub"
    "attribute.repository"  = "assertion.repository"
    "attribute.ref"         = "assertion.ref"
    "attribute.environment" = "assertion.environment"
  }

  # Tokens from any other repo are refused.
  attribute_condition = "assertion.repository == '${var.github_repository}'"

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

# Plan needs to write the state lock file, so both identities can edit state objects.
resource "google_storage_bucket_iam_member" "state" {
  for_each = { for pair in setproduct(keys(var.environments), ["apply", "plan"]) :
  "${pair[0]}/${pair[1]}" => { env = pair[0], who = pair[1] } }

  bucket = google_storage_bucket.state[each.value.env].name
  role   = "roles/storage.objectAdmin"
  member = (each.value.who == "apply"
    ? google_service_account.tf_apply[each.value.env].member
  : google_service_account.tf_plan[each.value.env].member)
}

# Apply runs only in a GitHub environment of the same name, so its protection rules
# (required reviewers for prod) gate every change.
resource "google_service_account_iam_member" "tf_apply_wif" {
  for_each = var.environments

  service_account_id = google_service_account.tf_apply[each.key].name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.environment/${each.key}"
}

# Plan may run from any pull request in this repo.
resource "google_service_account_iam_member" "tf_plan_wif" {
  for_each = var.environments

  service_account_id = google_service_account.tf_plan[each.key].name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/${var.github_repository}"
}
