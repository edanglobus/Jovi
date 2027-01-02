variable "project_id" {
  description = "GCP project of this environment."
  type        = string
}

variable "region" {
  description = "Cloud Run and Artifact Registry region."
  type        = string
}

variable "environment" {
  description = "dev, staging or prod. Must match the GitHub environment name."
  type        = string
}

variable "deploy_branch" {
  description = "The only branch that may deploy this environment (develop for dev, main otherwise)."
  type        = string
}

variable "github_wif_pool" {
  description = "Full Workload Identity pool name from the bootstrap output."
  type        = string
}

variable "initial_image" {
  description = "Image used only when the service is first created. CI deploys real images."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}

variable "min_instances" {
  description = "0 scales to zero (cheap; the first answer after a sleep took 4.9 s on dev, 2027-01-02). 1 keeps one warm (~$10/mo)."
  type        = number
  default     = 0
}

variable "wake_up_schedule" {
  description = "Cron for a call to /health that keeps an instance from sleeping (B1031). Empty: no calls. Google usually keeps an idle one about 15 minutes but promises nothing: where nobody may wait, use min_instances = 1."
  type        = string
  default     = ""
}

variable "max_instances" {
  description = "Upper bound on instances, which also bounds DB connections."
  type        = number
  default     = 3
}

variable "env" {
  description = "Plain env vars for the API. Never put secrets here."
  type        = map(string)
  default     = {}
}

variable "secret_env" {
  description = "Env var name to Secret Manager secret id. The secret must have a version."
  type        = map(string)
  default     = {}
}

variable "deletion_protection" {
  description = "Block terraform destroy of the service."
  type        = bool
  default     = true
}

variable "custom_domain" {
  description = "Own host name of the service, e.g. dev.example.com. Empty: only the run.app url."
  type        = string
  default     = ""
}

variable "labels" {
  description = "Labels on every resource."
  type        = map(string)
  default     = {}
}
