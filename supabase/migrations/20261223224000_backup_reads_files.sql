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

-- May this request read files of the bucket for the backup? Storage sets both settings itself, for
-- each request. Only the one operation the backup uses: a stolen key can't list names or make links.
-- Buckets by name, so a new one stays closed until someone decides.
create function files.backup_may_read(bucket text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    backup_may_read.bucket in ('job-media', 'receipts', 'logos', 'invoices')
      and current_setting('storage.operation', true) = 'storage.object.get_authenticated'
      and exists (
        select from platform.backup_storage_key k
         where k.key_hash = sha256(convert_to(
           nullif(current_setting('request.headers', true), '')::json ->> 'x-backup-key', 'UTF8'))),
    false)
$$;
revoke execute on function files.backup_may_read(text)
  from public, anon, authenticated, service_role, jovi_api;
grant usage on schema files to anon;
grant execute on function files.backup_may_read(text) to anon;

-- For `anon` only, so reads by people never run it. Reading only: no insert, update or delete policy.
create policy backup_read on storage.objects for select to anon
  using (files.backup_may_read(bucket_id));
