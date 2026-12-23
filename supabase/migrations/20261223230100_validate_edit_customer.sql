-- Validates the check 20261223230000_edit_customer added not valid (B503), in its own file so the
-- scan never holds the add's lock (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-23-0651-calendar-customers
alter table jobs.tech_adds validate constraint tech_adds_owner_saved_check;
