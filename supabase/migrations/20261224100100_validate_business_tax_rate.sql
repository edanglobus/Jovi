-- Validates the check 20261224100000_business_tax_rate added not valid (B487), in its own file so the
-- scan never holds the add's lock (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-24-0350-saved-tax-rate
alter table identity.businesses validate constraint businesses_tax_basis_points_check;
