-- Validates the check 20261224030000_business_setup_answers added not valid (B537), in its own file so
-- the scan never holds the add's lock (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-23-2030-business-keeps-trade
alter table identity.businesses validate constraint businesses_trade_check;
