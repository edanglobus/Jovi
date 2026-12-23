-- B419: the nightly file backup reads Storage with a key of its own, which can only read. Supabase has
-- no such key, so we check ours here. Spec: agent-os/specs/2026-12-23-0006-backup-files-read-only

-- The hash of that key, set by the job `backup-login`. No row: the rule below opens nothing.
-- No business_id (it belongs to no business), no audit trigger (no person changes it).
create table platform.backup_storage_key (
  only_row boolean primary key default true check (only_row),
  key_hash bytea not null check (length(key_hash) = 32),
  set_at timestamptz not null default now()
);
-- RLS on, no policy, no grant: only the database owner and the function below touch it.
alter table platform.backup_storage_key enable row level security;
revoke all on platform.backup_storage_key from public, anon, authenticated, service_role, jovi_api;

-- Does this request hold the backup's key, to read a file? Storage sets both settings itself, for
-- each request. Only the one operation the backup uses: a stolen key can't list names or make links.
create function files.backup_may_read() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    current_setting('storage.operation', true) = 'storage.object.get_authenticated'
      and exists (
        select from platform.backup_storage_key k
         where k.key_hash = sha256(convert_to(
           nullif(current_setting('request.headers', true), '')::json ->> 'x-backup-key', 'UTF8'))),
    false)
$$;
revoke execute on function files.backup_may_read()
  from public, anon, authenticated, service_role, jovi_api;
grant usage on schema files to anon;
grant execute on function files.backup_may_read() to anon;

-- For `anon` only, so reads by people never run it. Reading only: no insert, update or delete policy.
-- Buckets by name, so a new one stays closed until someone decides. The function sits in a `select`, so it
-- runs once per query: per file, anyone with the public key could make a list slow.
create policy backup_read on storage.objects for select to anon
  using (
    bucket_id in ('job-media', 'receipts', 'logos', 'invoices')
      and (select files.backup_may_read())
  );
