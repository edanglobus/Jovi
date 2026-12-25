-- Validates the checks 20261225230000 added not valid (B620), in its own file so the scan never holds the
-- add's lock (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-25-2300-clients-companies-properties
alter table customers.customers validate constraint customers_company_check;
alter table customers.customers validate constraint customers_properties_check;
