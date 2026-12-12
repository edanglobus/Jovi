output "ids" {
  description = "Secret id by name, for Cloud Run secret env vars."
  value       = { for name, secret in google_secret_manager_secret.this : name => secret.secret_id }
}
