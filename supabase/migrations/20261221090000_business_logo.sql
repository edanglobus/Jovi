-- Business logo (B148): the private `logos` bucket, files.business_logos (one ready logo per
-- business), Storage RLS on `logos`, the API's definer functions, the files.current_logo door,
-- and `logoId` in the messaging answers (receipt page, customer emails).
-- Spec: agent-os/specs/2026-12-21-0730-business-logo

-- The limits equal storageBuckets.logos in packages/shared/src/contract/files.ts (a db test checks).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('logos', 'logos', false, 2097152, array['image/png', 'image/jpeg'])
on conflict (id) do update
  set name = excluded.name, public = excluded.public, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create table files.business_logos (
  -- Made in the browser, so a retry reuses it. The file lives at <business_id>/<id>.
  id uuid primary key,
  business_id uuid not null references identity.businesses (id),
  -- As the owner picked it; shown in Business details only, never audited or logged.
  file_name text not null check (length(file_name) between 1 and 200),
  mime_type text not null check (mime_type in ('image/png', 'image/jpeg')),
  size_bytes integer not null check (size_bytes between 1 and 2097152),
  status text not null default 'pending'
    check (status in ('pending', 'ready', 'replaced', 'removed')),
  uploaded_by uuid not null references identity.users (id),
  created_at timestamptz not null default now(),
  ready_at timestamptz,
  -- When it stopped showing (replaced or removed).
  ended_at timestamptz,
  check ((status = 'pending') = (ready_at is null) or status in ('replaced', 'removed')),
  check ((status in ('replaced', 'removed')) = (ended_at is not null))
);
-- One ready logo per business.
create unique index business_logos_one_ready on files.business_logos (business_id)
  where status = 'ready';
create index business_logos_business on files.business_logos (business_id, created_at);
-- Foreign key to identity.users: deleting or merging a user scans by it.
create index business_logos_uploaded_by on files.business_logos (uploaded_by);

-- Inserts and deletes are captured as on every business table. Set and remove are updates the
-- definer functions audit themselves, one row each with its own action and no file name.
create trigger audit after insert or delete on files.business_logos
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('files.business_logos', 'id', false),
  ('files.business_logos', 'business_id', false),
  ('files.business_logos', 'file_name', true),
  ('files.business_logos', 'mime_type', false),
  ('files.business_logos', 'size_bytes', false),
  ('files.business_logos', 'status', false),
  ('files.business_logos', 'uploaded_by', false),
  ('files.business_logos', 'created_at', false),
  ('files.business_logos', 'ready_at', false),
  ('files.business_logos', 'ended_at', false);

-- Members holding business.manage may read the rows; writes go through the functions only.
alter table files.business_logos enable row level security;
revoke all on files.business_logos from authenticated, anon;
grant select on files.business_logos to authenticated;
grant select, insert, update, delete on files.business_logos to service_role;
create policy business_logos_read on files.business_logos for select to authenticated
  using (platform.can(business_id, 'business.manage'));

-- Cross-module door: the business's ready logo id, or null. Granted to no one.
create function files.current_logo(business uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select l.id from files.business_logos l
   where l.business_id = current_logo.business and l.status = 'ready'
$$;

create function files.logo_answer(saved files.business_logos) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'fileName', saved.file_name,
    'mimeType', saved.mime_type, 'sizeBytes', saved.size_bytes, 'addedAt', saved.ready_at,
    'bucket', 'logos', 'path', saved.business_id || '/' || saved.id)
$$;

-- Saves a pending logo, or answers the same pending one again (a fresh link). Answers
-- {outcome}: started (with bucket and path) | taken | not_found.
create function files.start_logo(business uuid, id uuid, file_name text, mime text,
                                 size integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  saved files.business_logos;
begin
  if caller is null or not platform.can(start_logo.business, 'business.manage') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  insert into files.business_logos (id, business_id, file_name, mime_type, size_bytes,
                                    uploaded_by)
  values (start_logo.id, start_logo.business, start_logo.file_name, start_logo.mime,
          start_logo.size, caller)
  -- A retry keeps the first name; finish takes size and type from Storage, not from here.
  on conflict do nothing;

  select l.* into saved from files.business_logos l where l.id = start_logo.id;
  if not found or saved.business_id <> start_logo.business or saved.uploaded_by <> caller
     or saved.status <> 'pending' then
    return jsonb_build_object('outcome', 'taken');
  end if;
  return jsonb_build_object('outcome', 'started', 'bucket', 'logos',
                            'path', saved.business_id || '/' || saved.id);
end
$$;

-- The uploader makes the logo the business's logo, with the size and type Storage saved; the
-- old ready one becomes replaced. Answers {outcome}: finished (with the logo) | missing |
-- not_found. Ready already: the same answer.
create function files.finish_logo(business uuid, id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved files.business_logos;
  stored jsonb;
begin
  if not platform.can(finish_logo.business, 'business.manage') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Two finishes in one business at once: the second waits here, then replaces the first, so
  -- the one-ready index never trips.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('files.logo:' || finish_logo.business, 0));
  select l.* into saved from files.business_logos l
   where l.id = finish_logo.id and l.business_id = finish_logo.business
     and l.uploaded_by = auth.uid()
     for update;
  if not found or saved.status in ('replaced', 'removed') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if saved.status = 'ready' then
    return jsonb_build_object('outcome', 'finished') || files.logo_answer(saved);
  end if;

  select o.metadata into stored from storage.objects o
   where o.bucket_id = 'logos' and o.name = saved.business_id || '/' || saved.id;
  if not found then
    return jsonb_build_object('outcome', 'missing');
  end if;

  update files.business_logos l set status = 'replaced', ended_at = now()
   where l.business_id = saved.business_id and l.status = 'ready';
  update files.business_logos l
     set status = 'ready', ready_at = now(),
         size_bytes = coalesce((stored ->> 'size')::integer, l.size_bytes),
         mime_type = case when stored ->> 'mimetype' in ('image/png', 'image/jpeg')
                          then stored ->> 'mimetype' else l.mime_type end
   where l.id = saved.id
  returning l.* into saved;
  perform audit.record(saved.business_id, auth.uid(), 'files.logo.set', 'files.business_logos',
                       saved.id, null, jsonb_build_object('status', 'ready'), null);
  return jsonb_build_object('outcome', 'finished') || files.logo_answer(saved);
end
$$;

-- The business's ready logo for the owner. Answers {outcome}: found (with the logo) | none |
-- not_found.
create function files.logo_of(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved files.business_logos;
begin
  if not platform.can(logo_of.business, 'business.manage') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select l.* into saved from files.business_logos l
   where l.business_id = logo_of.business and l.status = 'ready';
  if not found then
    return jsonb_build_object('outcome', 'none');
  end if;
  return jsonb_build_object('outcome', 'found') || files.logo_answer(saved);
end
$$;

-- Stops showing the business's logo. Answers {outcome}: removed | none | not_found.
create function files.remove_logo(business uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  gone uuid;
begin
  if not platform.can(remove_logo.business, 'business.manage') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  update files.business_logos l set status = 'removed', ended_at = now()
   where l.business_id = remove_logo.business and l.status = 'ready'
  returning l.id into gone;
  if gone is null then
    return jsonb_build_object('outcome', 'none');
  end if;
  perform audit.record(remove_logo.business, auth.uid(), 'files.logo.remove',
                       'files.business_logos', gone, jsonb_build_object('status', 'ready'),
                       jsonb_build_object('status', 'removed'), null);
  return jsonb_build_object('outcome', 'removed');
end
$$;

-- For the logo link (no caller, run as the system after its token checked out): the path when
-- that logo is still the ready one of a live business, else null.
create function files.logo_target(business uuid, logo uuid) returns text
language sql stable security definer set search_path = '' as $$
  select l.business_id || '/' || l.id
    from files.business_logos l
    join identity.businesses b on b.id = l.business_id and b.deleted_at is null
   where l.id = logo_target.logo and l.business_id = logo_target.business and l.status = 'ready'
$$;

-- Storage RLS asks these (B170) about the caller's own upload or read: now logos too.
create or replace function files.may_upload(bucket text, name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when may_upload.bucket = 'logos' then exists (
           select 1 from files.business_logos l
            where l.business_id || '/' || l.id = may_upload.name
              and l.status = 'pending' and l.uploaded_by = auth.uid()
              and platform.can(l.business_id, 'business.manage'))
         else exists (
           select 1 from files.attachments a
            where a.bucket = may_upload.bucket and a.storage_path = may_upload.name
              and a.state = 'pending' and a.deleted_at is null and a.uploaded_by = auth.uid()
              and files.may_change(a.business_id, a.job_id)) end
$$;

create or replace function files.may_read(bucket text, name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when may_read.bucket = 'logos' then exists (
           select 1 from files.business_logos l
            where l.business_id || '/' || l.id = may_read.name and l.status = 'ready'
              and platform.can(l.business_id, 'business.manage'))
         else exists (
           select 1 from files.attachments a
            where a.bucket = may_read.bucket and a.storage_path = may_read.name
              and a.state = 'ready' and a.deleted_at is null
              and jobs.file_access(a.business_id, a.job_id) is not null) end
$$;

revoke execute on function files.current_logo(uuid), files.logo_answer(files.business_logos),
  files.start_logo(uuid, uuid, text, text, integer), files.finish_logo(uuid, uuid),
  files.logo_of(uuid), files.remove_logo(uuid), files.logo_target(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function files.start_logo(uuid, uuid, text, text, integer),
  files.finish_logo(uuid, uuid), files.logo_of(uuid), files.remove_logo(uuid),
  files.logo_target(uuid, uuid) to jovi_api;

-- Storage RLS for logos. No update or delete policy: no one overwrites or deletes a logo file.
create policy logos_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and files.may_upload(bucket_id, name));
create policy logos_read on storage.objects for select to authenticated
  using (bucket_id = 'logos' and files.may_read(bucket_id, name));

-- The messaging answers gain `logoId` (files.current_logo), same answers otherwise.
create or replace function messaging.receipt_email(business uuid, job uuid, event uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  target jsonb := identity.business_for_email(receipt_email.business);
  shown jsonb := identity.business_for_receipt(receipt_email.business);
  facts jsonb;
  email text;
begin
  if target is null or shown is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  facts := jobs.receipt_job(receipt_email.business, receipt_email.job);
  if facts is null or facts ->> 'eventId' is distinct from receipt_email.event::text then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  email := customers.email_of(receipt_email.business, (facts ->> 'customerId')::uuid);
  if email is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'no_email');
  end if;
  return jsonb_build_object(
    'outcome', 'send',
    'to', email,
    'name', target ->> 'name',
    'address', target -> 'address',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = receipt_email.business
                             and s.email_hash = messaging.email_hash(email)),
    'number', (facts -> 'number'),
    'title', facts ->> 'title',
    'amountCents', (facts -> 'amountCents'),
    'closedAt', facts -> 'closedAt',
    'timeZone', shown ->> 'timeZone',
    'logoId', files.current_logo(receipt_email.business));
end
$$;

create or replace function messaging.receipt_page(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  shown jsonb := identity.business_for_receipt(receipt_page.business);
  facts jsonb;
begin
  if shown is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  facts := jobs.receipt_job(receipt_page.business, receipt_page.job);
  if facts is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Fails closed: a done job with no close time counts as expired. The only expiry check.
  if facts ->> 'closedAt' is null
     or now() > (facts ->> 'closedAt')::timestamptz + interval '7 days' then
    return jsonb_build_object('outcome', 'expired',
                              'business', jsonb_build_object('name', shown ->> 'name',
                                                             'phone', shown ->> 'phone'),
                              'logoId', files.current_logo(receipt_page.business));
  end if;
  return jsonb_build_object(
    'outcome', 'found',
    'business', jsonb_build_object('name', shown ->> 'name', 'phone', shown ->> 'phone'),
    'number', facts -> 'number',
    'closedAt', facts -> 'closedAt',
    'timeZone', shown ->> 'timeZone',
    'customerName', customers.name_of(receipt_page.business, (facts ->> 'customerId')::uuid),
    'address', facts ->> 'address',
    'title', facts ->> 'title',
    'amountCents', facts -> 'amountCents',
    'paymentMethod', facts ->> 'paymentMethod',
    'techName', identity.member_name(receipt_page.business, (facts ->> 'techId')::uuid),
    'logoId', files.current_logo(receipt_page.business));
end
$$;

create or replace function messaging.on_the_way_email(business uuid, job uuid, event uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  target jsonb := identity.business_for_email(on_the_way_email.business);
  facts jsonb;
  email text;
begin
  if target is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  facts := jobs.on_the_way_job(on_the_way_email.business, on_the_way_email.job,
                               on_the_way_email.event);
  if facts is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  if facts ->> 'status' <> 'on_the_way' then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_on_the_way');
  end if;
  email := customers.email_of(on_the_way_email.business, (facts ->> 'customerId')::uuid);
  if email is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'no_email');
  end if;
  return jsonb_build_object(
    'outcome', 'send',
    'to', email,
    'techName', identity.member_name(on_the_way_email.business, (facts ->> 'techId')::uuid),
    'name', target ->> 'name',
    'address', target -> 'address',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = on_the_way_email.business
                             and s.email_hash = messaging.email_hash(email)),
    'logoId', files.current_logo(on_the_way_email.business));
end
$$;

create or replace function messaging.review_request_email(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  target jsonb := identity.business_for_email(review_request_email.business);
  facts jsonb;
  email text;
  place text;
begin
  if target is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  facts := jobs.receipt_job(review_request_email.business, review_request_email.job);
  if facts is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  -- Fails closed: a late outbox delivery, or a done job with no close time, never sends.
  if facts ->> 'closedAt' is null
     or now() > (facts ->> 'closedAt')::timestamptz + interval '24 hours' then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'too_late');
  end if;
  email := customers.email_of(review_request_email.business, (facts ->> 'customerId')::uuid);
  if email is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'no_email');
  end if;
  place := identity.business_place_id(review_request_email.business);
  if place is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'no_place_id');
  end if;
  return jsonb_build_object(
    'outcome', 'send',
    'to', email,
    'name', target ->> 'name',
    'address', target -> 'address',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = review_request_email.business
                             and s.email_hash = messaging.email_hash(email)),
    'placeId', place,
    'logoId', files.current_logo(review_request_email.business));
end
$$;

create or replace function messaging.email_context(business uuid, email text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  target jsonb;
begin
  if not platform.can(email_context.business, 'customer.view') then
    raise exception 'customer.view is needed to prepare the business''s emails'
      using errcode = 'insufficient_privilege';
  end if;
  target := identity.business_for_email(email_context.business);
  if target is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return target || jsonb_build_object(
    'outcome', 'found',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = email_context.business
                             and s.email_hash = messaging.email_hash(email_context.email)),
    'logoId', files.current_logo(email_context.business));
end
$$;
