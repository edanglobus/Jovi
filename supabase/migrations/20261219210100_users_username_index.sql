-- One live or removed person per username (B37). An index on an existing table, in its own
-- migration (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-15-0510-login-without-sms (shape.md "B37 build")
create unique index if not exists users_username on identity.users (username);
