variable "project_id" {
  description = "GCP project that holds the secrets."
  type        = string
}

variable "names" {
  description = "Secret ids, kebab-case (e.g. sentry-dsn)."
  type        = list(string)
}

variable "labels" {
  description = "Labels on every secret."
  type        = map(string)
  default     = {}
}
