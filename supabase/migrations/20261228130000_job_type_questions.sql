-- The owner decides what each job type asks on New job (B751): add and edit take the list of questions
-- (`fields`, zod fieldDefinitionSchema, checked and given keys by the API).
-- Spec: agent-os/specs/2026-12-26-2000-job-type-questions

-- From 20261215214000_edit_job_types.sql, now with fields; the default serves an API without them.
-- Answers {outcome}: added {job_type} | name_taken | full (MAX_JOB_TYPES, 200 live types).
drop function jobs.add_job_type(uuid, text, text, integer, integer, integer);
create function jobs.add_job_type(business uuid, name text, icon text, duration_minutes integer,
                                  price_min_cents integer, price_max_cents integer,
                                  fields jsonb default '[]')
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
          add_job_type.price_min_cents, add_job_type.price_max_cents, add_job_type.fields,
          coalesce((select max(t.sort) + 1 from jobs.job_types t
                     where t.business_id = add_job_type.business and t.deleted_at is null), 0),
          null)
  returning * into saved;
  return jsonb_build_object('outcome', 'added', 'job_type', jobs.job_type_answer(saved));
end
$$;

revoke execute on function jobs.add_job_type(uuid, text, text, integer, integer, integer, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function jobs.add_job_type(uuid, text, text, integer, integer, integer, jsonb)
  to jovi_api;

-- From 20261220190000_job_type_percent.sql, now with `fields` among the changes: they always make a
-- new version, so jobs keep the questions they answered. Same values: nothing written.
-- Answers {outcome}: edited {job_type} | not_found | name_taken | price_range_invalid.
create or replace function jobs.edit_job_type(business uuid, job_type uuid, changes jsonb)
returns jsonb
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
  if changes ? 'fields' then wanted.fields := changes -> 'fields'; end if;
  if wanted.price_min_cents > wanted.price_max_cents then
    return jsonb_build_object('outcome', 'price_range_invalid');
  end if;
  if jobs.job_type_name_taken(edit_job_type.business, wanted.name, current.id) then
    return jsonb_build_object('outcome', 'name_taken');
  end if;

  if (wanted.name, wanted.price_min_cents, wanted.price_max_cents, wanted.fields)
     is not distinct from
     (current.name, current.price_min_cents, current.price_max_cents, current.fields) then
    return jsonb_build_object('outcome', 'edited', 'job_type', jobs.job_type_answer(current));
  end if;

  -- Other questions always make a new version: a job on its way was checked against the old ones.
  if wanted.fields = current.fields
     and not exists (select 1 from jobs.jobs j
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
                              price_max_cents, fields, sort, trade_pack, tech_percent)
  values (current.business_id, current.key, wanted.name, current.icon, current.duration_minutes,
          wanted.price_min_cents, wanted.price_max_cents, wanted.fields, current.sort,
          current.trade_pack, current.tech_percent)
  returning * into saved;
  update jobs.job_types t set replaced_by = saved.id where t.id = current.id;
  return jsonb_build_object('outcome', 'edited', 'job_type', jobs.job_type_answer(saved));
end
$$;
