-- Validates the checks 20261219210000_password_login added not valid (B37), each file one
-- transaction so the scan never holds the add's lock (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-15-0510-login-without-sms (shape.md "B37 build")
alter table identity.users validate constraint users_username_format;
alter table audit.log validate constraint log_business_or_own_login;
