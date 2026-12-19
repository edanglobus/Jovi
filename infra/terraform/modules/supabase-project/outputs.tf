output "project_ref" {
  description = "Supabase project ref (the id in the project URL)."
  value       = supabase_project.this.id
}

output "api_url" {
  description = "Supabase API URL for the app and the API."
  value       = "https://${supabase_project.this.id}.supabase.co"
}

output "db_password_secret" {
  description = "Secret Manager id holding the DB password."
  value       = google_secret_manager_secret.db_password.secret_id
}
