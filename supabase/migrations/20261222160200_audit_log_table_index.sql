-- B358: get started probes read one table's audit rows of a business after signup. occurred_at
-- last, so "after created_at" is an index bound too.
create index if not exists log_business_table on audit.log (business_id, table_name, occurred_at);
