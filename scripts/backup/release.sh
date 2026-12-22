#!/usr/bin/env bash
# Backs up an environment's database before a release and waits for the answer. The job restores
# and checks the backup before it stores it, so exit 0 means a good one exists. Anything else stops
# the release.
# Usage: scripts/backup/release.sh <gcp project> <region>
# Spec: agent-os/specs/2026-12-22-1935-off-site-backups
set -euo pipefail

project="${1:?usage: release.sh <gcp project> <region>}"
region="${2:?usage: release.sh <gcp project> <region>}"
job=backup-release
tries="${WAIT_TRIES:-45}"
pause="${WAIT_SECONDS:-20}"
err="$(mktemp)"
trap 'rm -f "$err"' EXIT

# Terraform makes the job and this identity's rights in its own workflow, which may still be
# running on the push that first adds them.
for ((i = 1; ; i++)); do
  gcloud run jobs describe "$job" --project="$project" --region="$region" >/dev/null 2>"$err" && break
  if ! grep -qiE 'NOT_FOUND|not found|cannot find|PERMISSION_DENIED|permission' "$err" || ((i >= tries)); then
    cat "$err" >&2
    echo "::error::No backup job $job in $project. The release stops: nothing ships without a backup."
    exit 1
  fi
  sleep "$pause"
done

# A right that was just granted takes a few minutes to count everywhere, so only a refusal is tried
# again. A backup that ran and failed never is.
for ((i = 1; ; i++)); do
  gcloud run jobs execute "$job" --project="$project" --region="$region" --wait --quiet 2>"$err" && break
  cat "$err" >&2
  if ! grep -q 'PERMISSION_DENIED' "$err" || ((i >= tries)); then
    echo "::error::The backup before this release failed, so the release stops. Reason: logs of Cloud Run job $job in $project."
    exit 1
  fi
  sleep "$pause"
done
echo "Database backed up, restored as a test and stored." | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
