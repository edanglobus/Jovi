variable "github_repository" {
  description = "GitHub repo allowed to deploy, as owner/name."
  type        = string
  default     = "edanglobus/jovi"
}

variable "billing_account_id" {
  description = "Billing account for new projects and budgets (XXXXXX-XXXXXX-XXXXXX)."
  type        = string
}

variable "create_projects" {
  description = "Create the GCP projects here. Set false if they already exist."
  type        = bool
  default     = true
}

variable "environments" {
  description = "One GCP project per environment, with its monthly budget alert in USD."
  type = map(object({
    project_id = string
    budget_usd = number
  }))
}

variable "region" {
  description = "Region for the state bucket. Matches the API region."
  type        = string
  default     = "us-east1"
}
