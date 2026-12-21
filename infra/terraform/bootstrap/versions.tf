terraform {
  required_version = "~> 1.17"

  # Bucket and prefix come from envs/bootstrap.gcs.tfbackend (terraform init -backend-config=...).
  backend "gcs" {}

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
