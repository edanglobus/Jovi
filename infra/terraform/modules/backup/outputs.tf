output "bucket" {
  description = "Backup bucket name."
  value       = google_storage_bucket.backups.name
}

output "writer_email" {
  description = "Create-only identity for backup jobs and the nightly photo sync."
  value       = google_service_account.writer.email
}
