-- Validates the checks 20261222130000_delete_my_account added not valid (B323), in its own file
-- so the scan never holds the add's lock (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-22-0130-delete-my-account
alter table audit.log validate constraint log_business_or_own_login;
alter table identity.invites validate constraint invites_open_has_contact;
