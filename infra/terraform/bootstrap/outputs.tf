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
