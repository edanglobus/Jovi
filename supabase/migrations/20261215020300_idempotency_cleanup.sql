-- Idempotency key cleanup (B68): the first pg_cron job (ADR 0018) deletes keys older than 24
-- hours, since an old answer can hold a customer's details (ADR 0011).
-- Spec: agent-os/specs/2026-12-15-0059-idempotency-cleanup

-- Hosted Supabase and `supabase start` load pg_cron; plain Postgres (CI, scripts/db-test.sh)
-- can't, so scripts/db/supabase-stub.sql makes a small `cron` schema first and this skips.
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'cron') then
    create extension if not exists pg_cron with schema pg_catalog;
  end if;
end
$$;

-- Deletes every business's keys older than 24 hours and answers how many. Safe to repeat. Not
-- security definer: the cron job runs it as the owner. Each delete writes its audit row
-- (answer logged as "changed", no actor).
create function platform.delete_old_idempotency_keys()
returns integer
language sql set search_path = '' as $$
  with gone as (
    delete from platform.idempotency_keys
     where created_at < now() - interval '24 hours'
    returning 1
  )
  select count(*)::integer from gone
$$;

-- Granted to no one: only the owner (the cron job) runs it.
revoke execute on function platform.delete_old_idempotency_keys()
  from public, anon, authenticated, service_role, jovi_api;

-- Hourly at minute 17. cron.schedule replaces a job of the same name, so one job stays.
select cron.schedule(
  'delete-old-idempotency-keys',
  '17 * * * *',
  'select platform.delete_old_idempotency_keys()'
);
