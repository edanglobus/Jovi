variable "environment" {
  description = "dev, staging or prod."
  type        = string

  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be dev, staging or prod."
  }
}

variable "project_id" {
  description = "GCP project of this environment (from bootstrap)."
  type        = string
}

variable "region" {
  description = "Main GCP region."
  type        = string
  default     = "us-east1"
}

variable "branch" {
  description = "The only branch that may change this environment (same as in bootstrap)."
  type        = string
}

variable "github_wif_pool" {
  description = "Workload Identity pool name (bootstrap output workload_identity_pool)."
  type        = string
}

variable "supabase_organization_id" {
  description = "Supabase organization slug."
  type        = string
}

variable "supabase_instance_size" {
  description = "Supabase compute size."
  type        = string
  default     = "micro"
}

variable "supabase_password_version" {
  description = "Bump to rotate the DB password (Supabase and Secret Manager get the same new value)."
  type        = number
  default     = 1
}

variable "supabase_publishable_key" {
  description = "Supabase publishable key (sb_publishable_...). Public, per environment; empty until known."
  type        = string
  default     = ""

  validation {
    condition     = var.supabase_publishable_key == "" || startswith(var.supabase_publishable_key, "sb_publishable_")
    error_message = "supabase_publishable_key must start with sb_publishable_ (never the sb_secret_ key)."
  }
}

variable "site_url" {
  description = "Base URL the auth flow redirects to."
  type        = string
}

variable "custom_domain" {
  description = "Own host name of the API and web, no https. Empty: only the run.app url. Make the mapping by hand first (infra/README.md)."
  type        = string
  default     = ""

  validation {
    condition     = var.custom_domain == "" || can(regex("^([a-z0-9-]+\\.)+[a-z]{2,}$", var.custom_domain))
    error_message = "custom_domain must be a plain host name like dev.example.com."
  }
}

variable "api" {
  description = "Cloud Run sizing and settings."
  type = object({
    min_instances  = optional(number, 0)
    max_instances  = optional(number, 3)
    log_level      = optional(string, "info")
    sms_provider   = optional(string, "fake")
    push_provider  = optional(string, "fake")
    email_provider = optional(string, "fake")
    # Cron for a call to /health that keeps the API from sleeping (B1031). Empty: none.
    wake_up_schedule = optional(string, "")
    # supabase needs supabase_publishable_key and the secret supabase-secret-key (B203).
    storage_provider = optional(string, "fake")
    # Verified sender, a@b.c or Name <a@b.c>. Required with resend (B129).
    email_from          = optional(string, "")
    deletion_protection = optional(bool, true)
    # Public https base of the API, no trailing slash. Required with resend (B129).
    public_api_url = optional(string, "")
    # Where help-screen feedback is emailed, one plain a@b.c. Required with resend (B327).
    support_email = optional(string, "")
    # Proxies in front of the API that append to X-Forwarded-For (TRUSTED_PROXY_COUNT).
    trusted_proxy_count = optional(number, 1)
    # Connections each instance keeps open (DB_MAX_CONNECTIONS). 2 x max_instances x this must
    # fit the pooler client limit of supabase_instance_size (platform/config.test.ts checks).
    db_max_connections = optional(number, 5)
    # Broad caps per minute (RATE_LIMIT_USER_PER_MINUTE, RATE_LIMIT_IP_PER_MINUTE), 1 to 100000.
    rate_limit_user_per_minute = optional(number, 300)
    rate_limit_ip_per_minute   = optional(number, 1200)
    # Web "Stay logged in" box, on or off (WEB_STAY_LOGGED_IN). On only after the GoTrue hand check.
    web_stay_logged_in = optional(string, "off")
    # The Servlex look on the web, off, choice (each person picks) or on (NEW_LOOK, ADR 0028).
    new_look = optional(string, "off")
    # The app's https page in each store (APP_STORE_URL, PLAY_STORE_URL). Empty until it is there.
    app_store_url  = optional(string, "")
    play_store_url = optional(string, "")
    # Secret env vars to mount. Add a name only after its secret has a version.
    secret_env = optional(map(string), {})
  })
  default = {}

  validation {
    condition     = var.api.trusted_proxy_count >= 0 && var.api.trusted_proxy_count <= 5 && floor(var.api.trusted_proxy_count) == var.api.trusted_proxy_count
    error_message = "api.trusted_proxy_count must be a whole number from 0 to 5 (TRUSTED_PROXY_COUNT in the API config)."
  }

  validation {
    condition     = var.api.db_max_connections >= 1 && var.api.db_max_connections <= 50 && floor(var.api.db_max_connections) == var.api.db_max_connections
    error_message = "api.db_max_connections must be a whole number from 1 to 50 (DB_MAX_CONNECTIONS in the API config)."
  }

  validation {
    condition     = alltrue([for cap in [var.api.rate_limit_user_per_minute, var.api.rate_limit_ip_per_minute] : cap >= 1 && cap <= 100000 && floor(cap) == cap])
    error_message = "api.rate_limit_user_per_minute and api.rate_limit_ip_per_minute must be whole numbers from 1 to 100000 (RATE_LIMIT_*_PER_MINUTE in the API config)."
  }

  validation {
    condition     = contains(["on", "off"], var.api.web_stay_logged_in)
    error_message = "api.web_stay_logged_in must be on or off (WEB_STAY_LOGGED_IN in the API config)."
  }

  validation {
    condition     = contains(["off", "choice", "on"], var.api.new_look)
    error_message = "api.new_look must be off, choice or on (NEW_LOOK in the API config)."
  }

  validation {
    condition     = contains(["fake", "expo"], var.api.push_provider)
    error_message = "api.push_provider must be fake or expo (same list as PUSH_PROVIDER in the API config)."
  }

  validation {
    condition     = contains(["fake", "supabase"], var.api.storage_provider)
    error_message = "api.storage_provider must be fake or supabase (same list as STORAGE_PROVIDER in the API config)."
  }

  validation {
    condition     = contains(["fake", "resend"], var.api.email_provider)
    error_message = "api.email_provider must be fake or resend (same list as EMAIL_PROVIDER in the API config)."
  }
}

variable "backup" {
  description = "Off-site backup settings."
  type = object({
    lock_retention  = optional(bool, false)
    image           = optional(string, "") # tag from `node scripts/backup/image.mjs --write`
    code_repository = optional(string, "") # one env only: there is one repository
    # Cron, UTC, on top of the daily backup. Empty: only the daily one.
    database_schedule = optional(string, "")
    # Log in as jovi_backup, which can only read. Only after the job backup-login passed (infra/README.md).
    read_only_login = optional(bool, false)
    # Raise to make a new password for jovi_backup, then run backup-login at once.
    login_password_version = optional(number, 1)
    # Read files with a key that can only read. Only after the job backup-login passed (infra/README.md).
    read_only_storage = optional(bool, false)
    # Raise to make a new storage key, then run backup-login at once.
    storage_key_version = optional(number, 1)
  })
  default = {}

  # The owner's database password can write too, so the login goes first.
  validation {
    condition     = !var.backup.read_only_storage || var.backup.read_only_login
    error_message = "backup.read_only_storage = true needs backup.read_only_login = true (infra/README.md)."
  }
}
