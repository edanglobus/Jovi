-- Storage base (B170): four private buckets, the files.attachments table, the rights door
-- jobs.file_access, the API's definer functions and Storage RLS on storage.objects.
-- Spec: agent-os/specs/2026-12-15-1030-storage-base
-- Files go from the phone straight to Storage with a signed link; the API keeps the row.

-- Buckets (product spec 8). The limits equal storageBuckets in packages/shared/src/contract/files.ts
-- (a db test checks). One statement, safe to run again.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('job-media', 'job-media', false, 5242880,
   array['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
  ('receipts', 'receipts', false, 10485760,
   array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']),
  ('exports', 'exports', false, 52428800,
   array['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv',
         'application/pdf']),
  ('imports', 'imports', false, 10485760,
   array['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv'])
on conflict (id) do update
  set name = excluded.name, public = excluded.public, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create schema files;
-- authenticated: Storage RLS runs may_upload and may_read as the caller.
grant usage on schema files to authenticated, service_role, jovi_api;
alter default privileges in schema files revoke execute on functions from public;

create table files.attachments (
  -- Made on the phone (product spec 8), so a retry reuses it.
  id uuid primary key,
  business_id uuid not null references identity.businesses (id),
  job_id uuid not null,
  kind text not null check (kind in ('photo', 'receipt')),
  bucket text not null check (bucket in ('job-media', 'receipts')),
  -- business_id/job_id/id, made by start_upload, never sent by the phone.
  storage_path text not null unique,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0),
  -- As the phone sent it; Storage can't hash it for us.
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  uploaded_by uuid not null references identity.users (id),
  state text not null default 'pending' check (state in ('pending', 'ready')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz,
  deleted_at timestamptz,
  foreign key (business_id, job_id) references jobs.jobs (business_id, id),
  check ((state = 'ready') = (finished_at is not null))
);
create index attachments_job_ready on files.attachments (business_id, job_id, created_at, id)
  where state = 'ready' and deleted_at is null;
-- The list index is partial: start, finish and the job foreign key need a plain one.
create index attachments_job on files.attachments (business_id, job_id);
-- Foreign key to identity.users: deleting or merging a user scans by it.
create index attachments_uploaded_by on files.attachments (uploaded_by);

create trigger set_updated_at before update on files.attachments
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on files.attachments
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('files.attachments', 'id', false),
  ('files.attachments', 'business_id', false),
  ('files.attachments', 'job_id', false),
  ('files.attachments', 'kind', false),
  ('files.attachments', 'bucket', false),
  ('files.attachments', 'storage_path', false),
  ('files.attachments', 'mime_type', false),
  ('files.attachments', 'size_bytes', false),
  ('files.attachments', 'sha256', false),
  ('files.attachments', 'uploaded_by', false),
  ('files.attachments', 'state', false),
  ('files.attachments', 'created_at', false),
  ('files.attachments', 'updated_at', false),
  ('files.attachments', 'finished_at', false),
  ('files.attachments', 'deleted_at', false);

-- RLS on with no policy and no grant: the app reads files through the API, the API through the
-- definer functions below (like identity.invites).
alter table files.attachments enable row level security;
revoke all on files.attachments from authenticated, anon;
grant select, insert, update, delete on files.attachments to service_role;

-- Cross-module door: how the caller may see a job's files. 'all': job.view_all in the business.
-- 'own': the caller's job while active, in a business they are active in (policy
-- jobs_read_given). Null otherwise, or no such live job. Granted to no one.
create function jobs.file_access(business uuid, job uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
           when platform.can(j.business_id, 'job.view_all') then 'all'
           when j.tech_id = auth.uid() and j.status in ('accepted', 'on_the_way', 'arrived')
                and j.business_id = any (platform.my_business_ids()) then 'own'
         end
    from jobs.jobs j
   where j.id = file_access.job and j.business_id = file_access.business and j.deleted_at is null
$$;
revoke execute on function jobs.file_access(uuid, uuid)
  from public, anon, authenticated, service_role;

-- May the caller upload to (start, finish) a file of this job right now? Live, never the token.
create function files.may_change(business uuid, job uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select platform.can(may_change.business, 'job.update_status')
         and jobs.file_access(may_change.business, may_change.job) is not null
$$;

create function files.answer(saved files.attachments) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'business_id', saved.business_id,
    'job_id', saved.job_id, 'kind', saved.kind, 'mime_type', saved.mime_type,
    'size_bytes', saved.size_bytes, 'sha256', saved.sha256, 'uploaded_by', saved.uploaded_by,
    'created_at', saved.created_at)
$$;

-- Saves a pending file, or answers the same pending one again (a fresh link). Answers
-- {outcome}: started (with bucket and path) | taken | not_found.
create function files.start_upload(business uuid, id uuid, job uuid, kind text, mime text,
                                   size integer, sha256 text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  saved files.attachments;
  target_bucket text;
begin
  if caller is null or not files.may_change(start_upload.business, start_upload.job) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  target_bucket := case start_upload.kind when 'photo' then 'job-media'
                                          when 'receipt' then 'receipts' end;
  if target_bucket is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  insert into files.attachments (id, business_id, job_id, kind, bucket, storage_path, mime_type,
                                 size_bytes, sha256, uploaded_by)
  values (start_upload.id, start_upload.business, start_upload.job, start_upload.kind,
          target_bucket,
          start_upload.business || '/' || start_upload.job || '/' || start_upload.id,
          start_upload.mime, start_upload.size, start_upload.sha256, caller)
  on conflict do nothing;

  select a.* into saved from files.attachments a where a.id = start_upload.id;
  if not found or saved.business_id <> start_upload.business or saved.job_id <> start_upload.job
     or saved.kind <> start_upload.kind or saved.uploaded_by <> caller
     or saved.state <> 'pending' or saved.deleted_at is not null then
    return jsonb_build_object('outcome', 'taken');
  end if;
  return jsonb_build_object('outcome', 'started', 'bucket', saved.bucket,
                            'path', saved.storage_path);
end
$$;

-- The uploader marks the file ready, with the size and type Storage saved. Answers {outcome}:
-- finished (with the row) | missing (no object yet) | not_found. Ready already: the same answer.
create function files.finish_upload(business uuid, id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved files.attachments;
  stored jsonb;
begin
  select a.* into saved from files.attachments a
   where a.id = finish_upload.id and a.business_id = finish_upload.business
     and a.uploaded_by = auth.uid() and a.deleted_at is null
     for update;
  if not found or not files.may_change(saved.business_id, saved.job_id) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if saved.state = 'ready' then
    return jsonb_build_object('outcome', 'finished') || files.answer(saved);
  end if;

  select o.metadata into stored from storage.objects o
   where o.bucket_id = saved.bucket and o.name = saved.storage_path;
  if not found then
    return jsonb_build_object('outcome', 'missing');
  end if;

  update files.attachments a
     set state = 'ready', finished_at = now(),
         size_bytes = coalesce((stored ->> 'size')::integer, a.size_bytes),
         mime_type = coalesce(stored ->> 'mimetype', a.mime_type)
   where a.id = saved.id
  returning a.* into saved;
  return jsonb_build_object('outcome', 'finished') || files.answer(saved);
end
$$;

-- Where a ready file lives, when the caller may read its job. Answers {outcome}: found (with
-- bucket and path) | not_found.
create function files.read_target(business uuid, id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('outcome', 'found', 'bucket', a.bucket, 'path', a.storage_path)
       from files.attachments a
      where a.id = read_target.id and a.business_id = read_target.business
        and a.state = 'ready' and a.deleted_at is null
        and jobs.file_access(a.business_id, a.job_id) is not null),
    jsonb_build_object('outcome', 'not_found'))
$$;

-- Ready files of a job the caller may read, oldest first, after (after_created, after_id).
-- Answers {outcome}: found (with items) | not_found.
create function files.job_attachments(business uuid, job uuid, after_created timestamptz,
                                      after_id uuid, max integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  items jsonb;
begin
  if jobs.file_access(job_attachments.business, job_attachments.job) is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select coalesce(jsonb_agg(files.answer(p) order by p.created_at, p.id), '[]'::jsonb) into items
    from (select a.* from files.attachments a
           where a.business_id = job_attachments.business and a.job_id = job_attachments.job
             and a.state = 'ready' and a.deleted_at is null
             and (job_attachments.after_created is null
                  or (a.created_at, a.id) > (job_attachments.after_created, job_attachments.after_id))
           order by a.created_at, a.id
           limit greatest(least(job_attachments.max, 101), 1)) p;
  return jsonb_build_object('outcome', 'found', 'items', items);
end
$$;

-- Storage RLS asks these about the caller's own upload or read; they answer only a boolean.
create function files.may_upload(bucket text, name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from files.attachments a
     where a.bucket = may_upload.bucket and a.storage_path = may_upload.name
       and a.state = 'pending' and a.deleted_at is null and a.uploaded_by = auth.uid()
       and files.may_change(a.business_id, a.job_id))
$$;

create function files.may_read(bucket text, name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from files.attachments a
     where a.bucket = may_read.bucket and a.storage_path = may_read.name
       and a.state = 'ready' and a.deleted_at is null
       and jobs.file_access(a.business_id, a.job_id) is not null)
$$;

revoke execute on all functions in schema files from public, anon, authenticated, service_role;
grant execute on function files.start_upload(uuid, uuid, uuid, text, text, integer, text),
  files.finish_upload(uuid, uuid), files.read_target(uuid, uuid),
  files.job_attachments(uuid, uuid, timestamptz, uuid, integer) to jovi_api;
grant execute on function files.may_upload(text, text), files.may_read(text, text)
  to authenticated;

-- Storage RLS ("checks membership like tables do"). No update or delete policy: no one
-- overwrites or deletes a file directly (deleting is B174, through the Storage API). exports
-- and imports get no policy yet (B173, the import item).
create policy files_upload on storage.objects for insert to authenticated
  with check (bucket_id in ('job-media', 'receipts') and files.may_upload(bucket_id, name));
create policy files_read on storage.objects for select to authenticated
  using (bucket_id in ('job-media', 'receipts') and files.may_read(bucket_id, name));
