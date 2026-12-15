-- B155: a job number per business, counting up from 1001, shown as #1042 (issue #150).
-- Spec: agent-os/specs/2026-12-15-0552-job-number. Display only: ids stay UUIDs.
-- Unique index: 20261215062100_job_number_index.sql (own file, see migrations.md).

alter table jobs.jobs add column number integer check (number >= 1001);
insert into audit.columns (table_name, column_name, personal) values ('jobs.jobs', 'number', false);

-- Numbers jobs that have none, per business by (created_at, id), after the business's highest
-- number (from 1001). The migration calls it once; granted to no one.
create function jobs.backfill_job_numbers() returns integer
language sql security definer set search_path = '' as $$
  with numbered as (
    select j.id,
           coalesce((select max(n.number) from jobs.jobs n where n.business_id = j.business_id), 1000)
             + row_number() over (partition by j.business_id order by j.created_at, j.id) as number
      from jobs.jobs j
     where j.number is null
  ),
  saved as (
    update jobs.jobs j set number = numbered.number from numbered where j.id = numbered.id
    returning 1)
  select count(*)::int from saved
$$;

revoke execute on function jobs.backfill_job_numbers() from public, anon, authenticated, service_role;

select jobs.backfill_job_numbers();
alter table jobs.jobs alter column number set not null;

-- Every insert path numbers the job (tests and seeds insert directly, not only jobs.create_job).
-- Creates in one business wait on its lock, so two at once get two numbers in a row; the lock
-- lasts to the end of the creating transaction. Soft deleted jobs still count, so a number is
-- never used again. Definer: the max must see every job of the business, not what RLS shows.
create function jobs.set_job_number() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.number is null then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('job_number:' || new.business_id::text, 0));
    select coalesce(max(j.number), 1000) + 1 into new.number
      from jobs.jobs j where j.business_id = new.business_id;
  end if;
  return new;
end
$$;
create trigger set_job_number before insert on jobs.jobs
  for each row execute function jobs.set_job_number();

-- A number never changes once given (the backfill gives one to a job that had none).
create function jobs.keep_job_number() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.number is not null and new.number is distinct from old.number then
    raise exception 'a job number never changes' using errcode = 'check_violation';
  end if;
  return new;
end
$$;
create trigger keep_job_number before update of number on jobs.jobs
  for each row execute function jobs.keep_job_number();

revoke execute on function jobs.set_job_number(), jobs.keep_job_number()
  from public, anon, authenticated, service_role;
