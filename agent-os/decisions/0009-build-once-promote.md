# 0009 Build the API image once and promote it

Status: accepted
Date: 2026-12-12

## Context

Each environment had its own Artifact Registry, which leads to building a new image per
environment. Then staging and prod can run slightly different code (a base image or library
moved between builds), and rolling back means building again. Edan approved the standard
"build once, promote" flow.

## Decision

- One shared Artifact Registry `jovi-api`, created in bootstrap in the prod project (where the
  GitHub trust already lives), so prod never depends on a lower environment's project
- Tag images by git tree hash (`code-<tree>`), plus `commit-<sha>` for people. The tree is the
  code itself, so the merge commit on `main` finds the image built on `develop`
- Tags are immutable. CI builds only when no image exists for the code (once per code version);
  every environment deploys that image by digest. Normally `develop` builds and `main` reuses;
  `main` builds only code `develop` never built (a hotfix, or a develop run that failed)
- `develop` deploys dev. `main` deploys staging, then prod after the `prod` reviewer approves
- Environment differences live only in Terraform config and Secret Manager
- One identity (`image-builder`, GitHub environment `build`) may push. Deployers only deploy;
  each Cloud Run service agent may read the registry
- Images that reached prod are tagged `release-<sha>` and kept; others expire after 90 days
  (the 30 newest always stay), so a rollback targets a released or recent version
- Accepted risk: staging could run an image that was never released and is older than 90 days
  and 30 builds. Then its next deploy replaces it; dev always runs one of the newest builds

## Consequences

What passed staging is byte-for-byte what runs in prod, and rollback is a manual run with an
older commit (no build). Dev images sit in the prod project's registry, which is fine because
they hold no data or secrets. A hotfix not yet built gets built once on `main`.

Since 2026-12-22 (B382) each deploy tests the new version with no traffic first, and dev migrates
its database before that. A failed test leaves the old version serving, so the manual rollback is
only for problems found later.
