-- Validates the key 20261227140000 added not valid (B714), in its own file so the scan never holds the
-- add's lock (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-26-1130-outside-techs-erased
set local lock_timeout = '5s';

alter table identity.memberships validate constraint memberships_login_fkey;
