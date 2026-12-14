#!/usr/bin/env bash
# `./stack.sh on`  = phone provider on (dummy Twilio + Send SMS hook), for sections e f g h
# `./stack.sh off` = phone provider off, the recommended setup, for sections i j
set -euo pipefail
cd "$(dirname "$0")"
case "${1:-}" in on) v=true ;; off) v=false ;; *) echo "usage: stack.sh on|off"; exit 1 ;; esac
python3 -I - "$v" <<'PY'
import re,sys
p="supabase/config.jsonc"; s=open(p).read()
s=re.sub(r'("twilio": \{\s*\n\s*"enabled": )(true|false)', lambda m: m.group(1)+sys.argv[1], s, count=1)
open(p,"w").write(s)
PY
export SUPABASE_AUTH_SMS_TWILIO_AUTH_TOKEN=dummy-not-a-secret
npx supabase stop >/dev/null 2>&1 || true
npx supabase start -x studio,imgproxy,vector,logflare,edge-runtime,storage-api,realtime,mailpit,postgres-meta,postgrest,supavisor >/dev/null 2>&1
echo "stack up, phone provider $1"
