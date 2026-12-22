output "bucket" {
  description = "Backup bucket name."
  value       = google_storage_bucket.backups.name
}
