variable "github_repository" {
  description = "GitHub repo allowed to deploy, as owner/name (exact case, as GitHub sends it)."
  type        = string
  default     = "edanglobus/Jovi"
}

# Ids, not names: a deleted or renamed repo's name can be taken by someone else.
variable "github_repository_id" {
  description = "Numeric id of the repo (gh api repos/OWNER/REPO --jq .id)."
  type        = string
  default     = "1493257757"
}

variable "github_owner_id" {
  description = "Numeric id of the repo owner (gh api repos/OWNER/REPO --jq .owner.id)."
  type        = string
  default     = "183516424"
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
  description = "One GCP project per environment: budget alert in budget_currency and the only branch that may change it."
  type = map(object({
    project_id = string
    budget_usd = number
    branch     = string
  }))
}

variable "region" {
  description = "Region for the state bucket. Matches the API region."
  type        = string
  default     = "us-east1"
}

variable "budget_currency" {
  description = "Currency of the billing account (budgets must match it), e.g. USD or ILS."
  type        = string
  default     = "USD"
}

# No default, so an apply can't silently skip the alert.
variable "alert_email" {
  description = "Who Google emails when our emails stop. One address, read by a person. Only in terraform.tfvars, which is git-ignored."
  type        = string

  validation {
    condition     = can(regex("^[^@\\s,]+@[^@\\s,]+\\.[^@\\s,]+$", var.alert_email))
    error_message = "alert_email must be one email address, like name@example.com."
  }
}

variable "email_alert_on" {
  description = "Send the \"Emails stopped\" alert. Set false to turn it off and keep its setup."
  type        = bool
  default     = true
}
