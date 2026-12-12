variable "organization_id" {
  description = "Supabase organization slug. Not a secret."
  type        = string
}

variable "name" {
  description = "Project name, e.g. jovi-prod."
  type        = string
}

variable "region" {
  description = "Supabase region. us-east-1 sits next to Cloud Run us-east1."
  type        = string
  default     = "us-east-1"
}

variable "instance_size" {
  description = "Compute size (micro is included in Pro)."
  type        = string
  default     = "micro"
}

variable "password_version" {
  description = "Bump to rotate the DB password."
  type        = number
  default     = 1
}

variable "site_url" {
  description = "Auth redirect base URL."
  type        = string
}

variable "gcp_project_id" {
  description = "GCP project whose Secret Manager keeps the DB password."
  type        = string
}

variable "labels" {
  description = "Labels on GCP resources."
  type        = map(string)
  default     = {}
}
