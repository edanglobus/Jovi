-- Validates the email check added `not valid` in 20261215181000 (B124). Its own migration, so the
-- add takes only a short lock and this scan holds a lock that still lets rows be read and written.
-- Spec: agent-os/specs/2026-12-15-1700-customer-email
alter table customers.customers validate constraint customers_email_check;
