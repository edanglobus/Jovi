# Shape: Build the API image once, promote it through dev, staging, prod

## Problem

The API had no deploy workflow yet, and each environment had its own image registry. A naive
pipeline builds a new image per environment, so what was tested in staging is not exactly what
reaches prod (a library or base image can change between builds), and rollback means rebuilding.

## Approach (Edan approved "build once, promote" on 2026-12-12)

- One shared Artifact Registry (made in bootstrap). Images are tagged by the git **tree** hash
  (`code-<tree>`): the same code always gets the same tag, even through a merge commit
- Merge to `develop`: build the image if no image for this code exists yet, push it, deploy to dev
- Merge `develop` into `main` (merge commit, same tree): no build, the same image (by digest)
  goes to staging, then to prod after the `prod` environment reviewer approves
- A hotfix whose code was never built gets built once on `main`, then follows the same path
- Environments differ only in config and secrets (Terraform), never in the image
- Rollback: run the Deploy workflow by hand with an older commit; it reuses that image, never builds
- Images that reached prod get a `release-<sha>` tag, which the cleanup policy keeps

## Out of scope

Mobile builds (EAS), database migrations in CI, custom domain.
