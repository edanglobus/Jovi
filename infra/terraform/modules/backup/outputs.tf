output "bucket" {
  description = "Backup bucket name."
  value       = google_storage_bucket.backups.name
}

output "reader_email" {
  description = "GitHub variable BACKUP_READER_SA_<env>: reads backups for the restore test."
  value       = one(google_service_account.reader[*].email)
}
