# Secret containers only. Values never pass through Terraform code or tfvars:
# add them with `gcloud secrets versions add <name> --data-file=-` (see infra/README.md).
resource "google_secret_manager_secret" "this" {
  for_each = toset(var.names)

  project   = var.project_id
  secret_id = each.value
  labels    = var.labels

  replication {
    auto {}
  }
}
