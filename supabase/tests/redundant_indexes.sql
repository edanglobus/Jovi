-- B206 acceptance: indexes made redundant by B176 are dropped, their kept twins stay.
-- Spec: agent-os/specs/2026-12-15-1607-drop-redundant-indexes
-- The guard against new prefix copies is check 4 in schema_rules.sql. All rolls back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(3);

select hasnt_index(
  'ledger', 'fix_requests', 'fix_requests_business',
  'Given the merged schema, when the catalog is read, then `ledger.fix_requests_business` does not exist'
);

select hasnt_index(
  'ledger', 'fix_requests', 'fix_requests_answered_entry',
  'Given the merged schema, when the catalog is read, then `ledger.fix_requests_answered_entry` does not exist'
);

select is(
  array(select c.relname::text
          from pg_index i
          join pg_class c on c.oid = i.indexrelid
         where i.indrelid = 'ledger.fix_requests'::regclass
           and c.relname in ('fix_requests_business_job', 'fix_requests_answered_entry_all')
         order by c.relname),
  '{fix_requests_answered_entry_all,fix_requests_business_job}'::text[],
  'Given the merged schema, when the catalog is read, then `ledger.fix_requests_business_job` and `ledger.fix_requests_answered_entry_all` still exist'
);

select * from finish();
rollback;
