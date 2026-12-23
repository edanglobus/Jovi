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
    frequent = 30 # retention keeps them 30 days anyway
    # Customer data stays 90 days at most (B231): 80, plus 7 days soft delete, plus a late clean-up.
    daily   = 80
    release = 80
    monthly = 2555 # 7 years; everyone in it is erased
    code    = 180
    marks   = 30
    hourly  = 30 # old name of frequent, on dev for a day; remove once that folder is empty
  }
}

variable "keep_gone_files_days" {
  description = "Delete the copy of a photo or receipt this many days after its mark. 90 days at most in all (B231), with room for missed nights."
  type        = number
  default     = 75
}

variable "database_schedule" {
  description = "When the regular database backup runs (cron, UTC). Each run downloads the whole database (B406). Empty: only the daily one."
  type        = string
  default     = ""
}

variable "database" {
  description = "The database to dump: session pooler host and user (IPv4; Supabase's direct host is IPv6 only), the secret id of its password, and the user of the read-only login."
  type = object({
    host            = string
    user            = string
    password_secret = string
    read_only_user  = string
  })
}

variable "read_only_login" {
  description = "The database jobs log in as the read-only user, not the owner. Only after backup-login passed here: before that every backup would fail."
  type        = bool
  default     = false
}

variable "login_password_version" {
  description = "Raise to make a new password for the read-only login. Then run backup-login at once: backups fail in between."
  type        = number
  default     = 1
}

variable "supabase_url" {
  description = "Supabase API URL, to read files from Storage."
  type        = string
}

variable "supabase_secret_key_secret" {
  description = "Secret id of the sb_secret_ key. Only the files job reads it, and only while read_only_storage is off."
  type        = string
}

variable "supabase_publishable_key" {
  description = "Supabase publishable key (public). The jobs send it next to the storage key."
  type        = string
}

variable "read_only_storage" {
  description = "The files job reads Storage with its own read-only key, not the Supabase secret key. Only after backup-login passed here: before that every file backup would fail."
  type        = bool
  default     = false
}

variable "storage_key_version" {
  description = "Raise to make a new storage key. Then run backup-login at once: file backups fail in between."
  type        = number
  default     = 1
}

variable "code_repository" {
  description = "Git URL for the weekly code copy. Empty: no code copy here."
  type        = string
  default     = ""
}

variable "deployer_email" {
  description = "Identity of the release workflow; it may start the release backup."
  type        = string
}

variable "reader_principal" {
  description = "Who may act as the backup reader (a workload identity principal set). Empty: no reader."
  type        = string
  default     = ""
}

variable "backup_image" {
  description = "Image of scripts/backup/Dockerfile, tagged by scripts/backup/image.mjs. Empty: no jobs."
  type        = string
  default     = ""
}

variable "labels" {
  description = "Labels on every resource."
  type        = map(string)
  default     = {}
}

variable "deletion_protection" {
  description = "Block terraform destroy of the backup jobs."
  type        = bool
  default     = true
}
