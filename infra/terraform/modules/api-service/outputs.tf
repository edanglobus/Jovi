output "url" {
  description = "Public URL of the API."
  value       = google_cloud_run_v2_service.api.uri
}

output "service_name" {
  description = "Cloud Run service name, for gcloud run deploy."
  value       = google_cloud_run_v2_service.api.name
}

output "image_repository" {
  description = "Where CI pushes images: <region>-docker.pkg.dev/<project>/jovi."
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.images.repository_id}"
}

output "deployer_email" {
  description = "Service account CI impersonates to deploy (GitHub variable API_DEPLOYER_SA)."
  value       = google_service_account.deployer.email
}

output "runtime_email" {
  description = "Service account the API runs as."
  value       = google_service_account.runtime.email
}
