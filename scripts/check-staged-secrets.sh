#!/bin/sh
# pre-commit: scan staged changes for secrets with gitleaks. CI scans again, so a missing
# local gitleaks only warns. Install: brew install gitleaks
if command -v gitleaks >/dev/null 2>&1; then
  gitleaks git --staged --redact --no-banner
else
  echo "warning: gitleaks not installed, secret scan runs in CI only (brew install gitleaks)"
fi
