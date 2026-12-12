terraform {
  required_version = "~> 1.17"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 8.12"
    }
  }
}

# Budgets and some IAM APIs need a quota project when you run with your own login.
provider "google" {
  user_project_override = true
  billing_project       = var.environments["prod"].project_id
}
