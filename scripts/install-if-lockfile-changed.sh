#!/bin/sh
# post-merge / post-checkout: reinstall when pnpm-lock.yaml changed, so nobody runs stale deps.
# $1/$2 are the old/new refs on checkout; on merge we compare ORIG_HEAD to HEAD.
OLD="${1:-ORIG_HEAD}"
NEW="${2:-HEAD}"
if git diff --name-only "$OLD" "$NEW" 2>/dev/null | grep -q "^pnpm-lock.yaml$"; then
  echo "pnpm-lock.yaml changed: running pnpm install"
  pnpm install --frozen-lockfile
fi
