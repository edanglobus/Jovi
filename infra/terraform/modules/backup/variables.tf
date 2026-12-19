variable "project_id" {
  description = "GCP project of this environment."
  type        = string
}

variable "location" {
  description = "Bucket region. Keep it away from Supabase (AWS us-east-1)."
  type        = string
  default     = "US-CENTRAL1"
}

variable "job_region" {
  description = "Region of the backup job and its schedule."
  type        = string
}

variable "retention_days" {
  description = "Days no object can be deleted."
  type        = number
  default     = 30
}

variable "lock_retention" {
  description = "Lock the retention policy. IRREVERSIBLE: the bucket cannot be deleted early."
  type        = bool
  default     = false
}

variable "keep_days" {
  description = "Delete objects under each prefix after this many days."
  type        = map(number)
  default = {
    hourly  = 30 # retention keeps them 30 days anyway
    daily   = 90
    monthly = 2555 # 7 years
    photos  = 2555
  }
}

variable "database_url_secret" {
  description = "Secret id with a direct (not pooled) Postgres URL for pg_dump."
  type        = string
}

variable "backup_image" {
  description = "Image with pg_dump that uploads to the bucket. Empty skips the job for now."
  type        = string
  default     = ""
}

variable "schedule" {
  description = "Cron schedule for pg_dump, UTC."
  type        = string
  default     = "7 * * * *"
}

variable "labels" {
  description = "Labels on every resource."
  type        = map(string)
  default     = {}
}

variable "deletion_protection" {
  description = "Block terraform destroy of the backup job."
  type        = bool
  default     = true
}
