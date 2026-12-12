output "url" {
  description = "Public URL of the API."
  value       = google_cloud_run_v2_service.api.uri
}

output "service_name" {
  description = "Cloud Run service name, for gcloud run deploy."
  value       = google_cloud_run_v2_service.api.name
}

output "deployer_email" {
  description = "Service account CI impersonates to deploy (GitHub variable API_DEPLOYER_SA)."
  value       = data.google_service_account.deployer.email
}

output "runtime_email" {
  description = "Service account the API runs as."
  value       = google_service_account.runtime.email
}
