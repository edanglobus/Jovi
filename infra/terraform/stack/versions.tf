terraform {
  required_version = "~> 1.17"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 8.12"
    }
    supabase = {
      source  = "supabase/supabase"
      version = "~> 1.12"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.9"
    }
  }

  # Bucket and prefix come from envs/<env>.gcs.tfbackend (terraform init -backend-config=...).
  backend "gcs" {}
}

provider "google" {
  project = var.project_id
  region  = var.region

  default_labels = {
    app         = "jovi"
    environment = var.environment
    managed_by  = "terraform"
  }
}

# Reads SUPABASE_ACCESS_TOKEN from the environment. Never put it in a file.
provider "supabase" {}
