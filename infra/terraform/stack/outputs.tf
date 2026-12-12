output "api_url" {
  description = "Public API URL."
  value       = module.api.url
}

output "api_service_name" {
  description = "Cloud Run service name."
  value       = module.api.service_name
}

output "api_image_repository" {
  description = "Artifact Registry path for API images."
  value       = module.api.image_repository
}

output "api_deployer_email" {
  description = "GitHub variable API_DEPLOYER_SA_<ENV>."
  value       = module.api.deployer_email
}

output "supabase_project_ref" {
  description = "Supabase project ref."
  value       = module.supabase.project_ref
}

output "supabase_url" {
  description = "Supabase API URL."
  value       = module.supabase.api_url
}

output "backup_bucket" {
  description = "Off-site backup bucket."
  value       = module.backup.bucket
}
