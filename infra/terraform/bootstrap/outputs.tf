output "workload_identity_provider" {
  description = "Set as GitHub variable GCP_WIF_PROVIDER and in envs/*.tfvars."
  value       = google_iam_workload_identity_pool_provider.github.name
}

output "workload_identity_pool" {
  description = "Pool name for envs/*.tfvars (github_wif_pool)."
  value       = google_iam_workload_identity_pool.github.name
}

output "state_buckets" {
  description = "Bucket per environment for envs/<env>.gcs.tfbackend."
  value       = { for env, bucket in google_storage_bucket.state : env => bucket.name }
}

output "ci_service_accounts" {
  description = "Set as GitHub variables TF_APPLY_SA_<ENV> and TF_PLAN_SA_<ENV>."
  value = { for env, _ in var.environments : env => {
    apply = google_service_account.tf_apply[env].email
    plan  = google_service_account.tf_plan[env].email
  } }
}

output "api_deployer_service_accounts" {
  description = "Set as GitHub variables API_DEPLOYER_SA_<env>."
  value       = { for env, sa in google_service_account.api_deployer : env => sa.email }
}

# Artifact Registry needs an image name inside the repository: <host>/<project>/<repo>/<image>.
output "api_image" {
  description = "Set as GitHub variable API_IMAGE (shared by all environments)."
  value       = "${var.region}-docker.pkg.dev/${local.wif_project}/${google_artifact_registry_repository.api_images.repository_id}/api"
}

output "image_builder_service_account" {
  description = "Set as GitHub variable IMAGE_BUILDER_SA."
  value       = google_service_account.image_builder.email
}
