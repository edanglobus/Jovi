-- Validates the check 20261222201000_delete_account_code added not valid (B391), in its own file
-- so the scan never holds the add's lock (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-22-1804-delete-account-code
alter table identity.email_codes validate constraint email_codes_purpose_check;
