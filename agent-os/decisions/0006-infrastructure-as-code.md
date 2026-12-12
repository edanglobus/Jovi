# 0006 Infrastructure as code from day one

Status: accepted
Date: 2026-12-12

## Context

The DevOps plan allowed manual cloud setup during the pilot. Edan asked for Terraform from the
start, so every environment and container comes up the same way each time. The plan runs the API
on Cloud Run, which has no Kubernetes and so no Helm.

## Decision

- Terraform 1.17 for Google Cloud (Cloud Run, Artifact Registry, Secret Manager, Workload
  Identity Federation, backup bucket, Cloud Scheduler, budgets) and Supabase (official provider)
- One GCP project and one Supabase project per environment: dev, staging, prod
- One shared stack, per-env tfvars; remote state in a versioned GCS bucket per environment
- A small bootstrap run once by a person creates what CI needs to run Terraform itself
- CI: fmt/validate/tflint on every PR, plan on infra PRs, apply after merge (develop to dev,
  main to staging then prod with approval). Agents never apply
- Helm waits for the move to GKE (stage 3); until then Terraform describes the container service

## Consequences

Setup takes one bootstrap run and a few GitHub settings. No console drift: a manual change shows
up in the next plan. A second set of projects costs almost nothing (scale to zero), but each extra
Supabase project costs about $10/month of compute on a paid org.
