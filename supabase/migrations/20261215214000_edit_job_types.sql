-- Add, rename, change the price of and archive job types (B112, product spec 8.5 "fully
-- editable", 8.6 "Business settings": business.manage). Jobs keep the old name and price: a type
-- row any job points at is never changed; an edit archives it and adds a new version.
-- Spec: agent-os/specs/2026-12-15-2100-edit-job-types

-- The newer version that replaced this row (an edit of a type jobs use). Null: not replaced.
alter table jobs.job_types add column replaced_by uuid;
alter table jobs.job_types add constraint job_types_replaced_by
  foreign key (business_id, replaced_by) references jobs.job_types (business_id, id)
  on delete restrict;
-- Not partial: the B176 schema rule wants a whole index behind every foreign key.
create index job_types_business_replaced_by on jobs.job_types (business_id, replaced_by);
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.job_types', 'replaced_by', false);

-- One live type per name, case and outer spaces ignored.
create unique index job_types_business_live_name on jobs.job_types (business_id, lower(btrim(name)))
  where deleted_at is null;

-- A job type as jobs.list_job_types answers it. Not security definer: only the functions below
-- call it.
create function jobs.job_type_answer(saved jobs.job_types) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', saved.id, 'key', saved.key, 'name', saved.name, 'icon', saved.icon,
    'duration_minutes', saved.duration_minutes, 'price_min_cents', saved.price_min_cents,
    'price_max_cents', saved.price_max_cents, 'fields', saved.fields)
$$;

-- A free live key made from the name: lower case, other characters to _, a leading letter,
-- then _2, _3... when a live type has it.
create function jobs.free_job_type_key(business uuid, type_name text) returns text
language plpgsql stable set search_path = '' as $$
declare
  base text := btrim(regexp_replace(lower(btrim(type_name)), '[^a-z0-9]+', '_', 'g'), '_');
  candidate text;
  n integer := 1;
begin
  if base !~ '^[a-z]' then
    base := rtrim('type_' || base, '_');
  end if;
  candidate := base;
  while exists (select 1 from jobs.job_types t
                 where t.business_id = free_job_type_key.business and t.key = candidate
                   and t.deleted_at is null) loop
    n := n + 1;
    candidate := base || '_' || n;
  end loop;
  return candidate;
end
$$;

-- True when another live type of the business has this name (case and outer spaces ignored).
create function jobs.job_type_name_taken(business uuid, type_name text, other_than uuid)
returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from jobs.job_types t
                  where t.business_id = job_type_name_taken.business and t.deleted_at is null
                    and lower(btrim(t.name)) = lower(btrim(job_type_name_taken.type_name))
                    and t.id is distinct from job_type_name_taken.other_than)
$$;

-- Adds a job type with no custom fields, after the others. Needs business.manage. Answers
-- {outcome}: added {job_type} | name_taken | full (MAX_JOB_TYPES, 200 live types).
create function jobs.add_job_type(business uuid, name text, icon text, duration_minutes integer,
                                  price_min_cents integer, price_max_cents integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved jobs.job_types;
begin
  if not platform.can(add_job_type.business, 'business.manage') then
    raise exception 'only someone who manages the business can add a job type'
      using errcode = 'insufficient_privilege';
  end if;
  -- One add at a time per business, so the count and the key stay right.
  perform 1 from identity.businesses b where b.id = add_job_type.business for no key update;
  if jobs.job_type_name_taken(add_job_type.business, add_job_type.name, null) then
    return jsonb_build_object('outcome', 'name_taken');
  end if;
  if (select count(*) from jobs.job_types t
       where t.business_id = add_job_type.business and t.deleted_at is null) >= 200 then
    return jsonb_build_object('outcome', 'full');
  end if;
  insert into jobs.job_types (business_id, key, name, icon, duration_minutes, price_min_cents,
                              price_max_cents, fields, sort, trade_pack)
  values (add_job_type.business,
          jobs.free_job_type_key(add_job_type.business, add_job_type.name),
          btrim(add_job_type.name), add_job_type.icon, add_job_type.duration_minutes,
          add_job_type.price_min_cents, add_job_type.price_max_cents, '[]',
          coalesce((select max(t.sort) + 1 from jobs.job_types t
                     where t.business_id = add_job_type.business and t.deleted_at is null), 0),
          null)
  returning * into saved;
  return jsonb_build_object('outcome', 'added', 'job_type', jobs.job_type_answer(saved));
end
$$;

-- Renames a live job type or changes its price range. `changes` holds only the keys sent
-- (name, price_min_cents, price_max_cents); null clears a price. Needs business.manage. A type
-- no job uses (any status, deleted too) changes in place; else the old row is archived with
-- replaced_by naming a new version (same key, icon, duration, fields, sort, pack). Same values:
-- nothing written. Answers {outcome}: edited {job_type} | not_found | name_taken |
-- price_range_invalid.
create function jobs.edit_job_type(business uuid, job_type uuid, changes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.job_types;
  wanted jobs.job_types;
  saved jobs.job_types;
begin
  if not platform.can(edit_job_type.business, 'business.manage') then
    raise exception 'only someone who manages the business can edit a job type'
      using errcode = 'insufficient_privilege';
  end if;
  -- The same business lock as jobs.add_job_type, taken first, so a racing add and rename to one
  -- name see each other (name_taken, not a unique index error).
  perform 1 from identity.businesses b where b.id = edit_job_type.business for no key update;
  -- FOR UPDATE also waits for a job being saved with this type (its key share lock), so the
  -- "used by a job" check below sees it.
  select * into current from jobs.job_types t
   where t.id = edit_job_type.job_type and t.business_id = edit_job_type.business
     and t.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  wanted := current;
  if changes ? 'name' then wanted.name := btrim(changes ->> 'name'); end if;
  if changes ? 'price_min_cents' then
    wanted.price_min_cents := (changes ->> 'price_min_cents')::integer;
  end if;
  if changes ? 'price_max_cents' then
    wanted.price_max_cents := (changes ->> 'price_max_cents')::integer;
  end if;
  if wanted.price_min_cents > wanted.price_max_cents then
    return jsonb_build_object('outcome', 'price_range_invalid');
  end if;
  if jobs.job_type_name_taken(edit_job_type.business, wanted.name, current.id) then
    return jsonb_build_object('outcome', 'name_taken');
  end if;

  if (wanted.name, wanted.price_min_cents, wanted.price_max_cents)
     is not distinct from (current.name, current.price_min_cents, current.price_max_cents) then
    return jsonb_build_object('outcome', 'edited', 'job_type', jobs.job_type_answer(current));
  end if;

  if not exists (select 1 from jobs.jobs j
                  where j.business_id = edit_job_type.business and j.job_type_id = current.id) then
    update jobs.job_types t
       set name = wanted.name, price_min_cents = wanted.price_min_cents,
           price_max_cents = wanted.price_max_cents
     where t.id = current.id
    returning * into saved;
    return jsonb_build_object('outcome', 'edited', 'job_type', jobs.job_type_answer(saved));
  end if;

  -- Archived first: the new version takes the same key and maybe the same name (live unique).
  update jobs.job_types t set deleted_at = now() where t.id = current.id;
  insert into jobs.job_types (business_id, key, name, icon, duration_minutes, price_min_cents,
                              price_max_cents, fields, sort, trade_pack)
  values (current.business_id, current.key, wanted.name, current.icon, current.duration_minutes,
          wanted.price_min_cents, wanted.price_max_cents, current.fields, current.sort,
          current.trade_pack)
  returning * into saved;
  update jobs.job_types t set replaced_by = saved.id where t.id = current.id;
  return jsonb_build_object('outcome', 'edited', 'job_type', jobs.job_type_answer(saved));
end
$$;

-- Archives a job type: new jobs can't use it, jobs that use it keep it. Needs business.manage.
-- Answers {outcome}: archived {archived_at} | not_found (missing, another business's, or
-- replaced by a newer version). Again: the same archived_at, nothing written.
create function jobs.archive_job_type(business uuid, job_type uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.job_types;
begin
  if not platform.can(archive_job_type.business, 'business.manage') then
    raise exception 'only someone who manages the business can archive a job type'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.job_types t
   where t.id = archive_job_type.job_type and t.business_id = archive_job_type.business
     for update;
  if not found or current.replaced_by is not null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.deleted_at is null then
    update jobs.job_types t set deleted_at = now() where t.id = current.id
    returning * into current;
  end if;
  return jsonb_build_object('outcome', 'archived', 'archived_at', current.deleted_at);
end
$$;

-- Like jobs.job_type_for_job, plus the job's own type even when archived (renamed since), so an
-- open job's custom fields can still be edited. Needs job.create. Answers {outcome}:
-- found {fields} | not_found.
create function jobs.job_type_for_edit(business uuid, job uuid, job_type uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  type_fields jsonb;
begin
  if not platform.can(job_type_for_edit.business, 'job.create') then
    raise exception 'only someone who creates jobs can read a job type for one'
      using errcode = 'insufficient_privilege';
  end if;
  select t.fields into type_fields from jobs.job_types t
   where t.id = job_type_for_edit.job_type and t.business_id = job_type_for_edit.business
     and (t.deleted_at is null
          or exists (select 1 from jobs.jobs j
                      where j.id = job_type_for_edit.job and j.business_id = t.business_id
                        and j.job_type_id = t.id and j.deleted_at is null));
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found', 'fields', type_fields);
end
$$;

-- Same as before, without the type's deleted_at filter: a notification about a job still shows
-- its type's name after the type is archived or renamed.
create or replace function jobs.title_seen_by_caller(business uuid, job uuid) returns text
language sql stable set search_path = '' as $$
  select t.name
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
   where j.business_id = title_seen_by_caller.business and j.id = title_seen_by_caller.job
     and j.deleted_at is null
     and j.business_id = any (platform.my_business_ids())
     and (platform.can(j.business_id, 'job.view_all')
          or (j.tech_id = auth.uid() and j.status in ('accepted', 'on_the_way', 'arrived'))
          or (j.status = 'offered'
              and auth.uid() = any (dispatch.open_offer_tech_ids(j.business_id, j.id))))
$$;

-- Same as before (20261215103050), one change: the job's own current type passes even when
-- archived (renamed since); only a new type must be live.
create or replace function jobs.edit_job(business uuid, job uuid, changes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
  wanted jobs.jobs;
  notified boolean := false;
begin
  if not platform.can(edit_job.business, 'job.create')
     or not platform.can(edit_job.business, 'job.view_all') then
    raise exception 'only someone who creates jobs and sees every job can edit one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = edit_job.job and j.business_id = edit_job.business and j.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'illegal');
  end if;

  wanted := current;
  if changes ? 'address' then wanted.address := btrim(changes ->> 'address'); end if;
  if changes ? 'job_type_id' then wanted.job_type_id := (changes ->> 'job_type_id')::uuid; end if;
  if changes ? 'custom_fields' then wanted.custom_fields := changes -> 'custom_fields'; end if;
  if changes ? 'scheduled_at' then
    wanted.scheduled_at := (changes ->> 'scheduled_at')::timestamptz;
  end if;
  if changes ? 'urgent' then wanted.urgent := (changes ->> 'urgent')::boolean; end if;
  if changes ? 'quoted_price_cents' then
    wanted.quoted_price_cents := (changes ->> 'quoted_price_cents')::integer;
  end if;
  if changes ? 'lead_source' then wanted.lead_source := changes ->> 'lead_source'; end if;
  if changes ? 'notes' then wanted.notes := nullif(btrim(changes ->> 'notes'), ''); end if;

  if changes ? 'job_type_id'
     and wanted.job_type_id is distinct from current.job_type_id
     and not exists (select 1 from jobs.job_types t
                      where t.id = wanted.job_type_id and t.business_id = edit_job.business
                        and t.deleted_at is null) then
    return jsonb_build_object('outcome', 'unknown_job_type');
  end if;
  -- Only a changed time: an old past time left as it is stays.
  if wanted.scheduled_at is distinct from current.scheduled_at
     and wanted.scheduled_at < now() - interval '5 minutes' then
    return jsonb_build_object('outcome', 'scheduled_in_past');
  end if;

  if (wanted.address, wanted.job_type_id, wanted.custom_fields, wanted.scheduled_at, wanted.urgent,
      wanted.quoted_price_cents, wanted.lead_source, wanted.notes)
     is not distinct from
     (current.address, current.job_type_id, current.custom_fields, current.scheduled_at,
      current.urgent, current.quoted_price_cents, current.lead_source, current.notes) then
    return jsonb_build_object('outcome', 'edited', 'job', jobs.job_answer(current),
                              'tech_notified', false);
  end if;

  update jobs.jobs j
     set address = wanted.address, job_type_id = wanted.job_type_id,
         custom_fields = wanted.custom_fields, scheduled_at = wanted.scheduled_at,
         urgent = wanted.urgent, quoted_price_cents = wanted.quoted_price_cents,
         lead_source = wanted.lead_source, notes = wanted.notes
   where j.id = edit_job.job
  returning * into current;

  if current.status in ('accepted', 'on_the_way', 'arrived') and current.tech_id is not null
     and current.tech_id <> auth.uid() then
    notified := messaging.notify_job_changed(edit_job.business, edit_job.job, current.tech_id);
  end if;
  return jsonb_build_object('outcome', 'edited', 'job', jobs.job_answer(current),
                            'tech_notified', notified);
end
$$;

revoke execute on function jobs.job_type_answer(jobs.job_types),
  jobs.free_job_type_key(uuid, text), jobs.job_type_name_taken(uuid, text, uuid)
  from public, anon, authenticated, service_role, jovi_api;
revoke execute on function jobs.add_job_type(uuid, text, text, integer, integer, integer),
  jobs.edit_job_type(uuid, uuid, jsonb), jobs.archive_job_type(uuid, uuid),
  jobs.job_type_for_edit(uuid, uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function jobs.add_job_type(uuid, text, text, integer, integer, integer),
  jobs.edit_job_type(uuid, uuid, jsonb), jobs.archive_job_type(uuid, uuid),
  jobs.job_type_for_edit(uuid, uuid, uuid)
  to jovi_api;
