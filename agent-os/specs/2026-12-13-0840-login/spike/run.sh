#!/usr/bin/env bash
# Runs the B43 proof against the local stack. Start it first: `npx supabase start` in this folder.
# Config comes from `supabase status` (local demo keys), never from code.
set -euo pipefail
cd "$(dirname "$0")"
eval "$(npx supabase status -o env 2>/dev/null | grep -E '^(API_URL|DB_URL|PUBLISHABLE_KEY|SECRET_KEY|ANON_KEY|SERVICE_ROLE_KEY)=')"
export SUPABASE_URL="$API_URL" DATABASE_URL="$DB_URL" PUBLISHABLE_KEY SECRET_KEY ANON_KEY SERVICE_ROLE_KEY
node proof.mjs "$@"
