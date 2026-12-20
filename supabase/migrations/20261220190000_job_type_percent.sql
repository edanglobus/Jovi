-- B298: a tech percent per job type (Edan on #485). Close order: the job's own percent, then the
-- job type's, then the tech's, then the business default. Spec:
-- agent-os/specs/2026-12-20-1830-job-type-percent
-- Read at close, never stamped on the job: a closed job keeps jobs.jobs.tech_percent.

alter table jobs.job_types add column tech_percent smallint check (tech_percent between 0 and 100);
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.job_types', 'tech_percent', false);

-- Members read job types directly (policy job_types_read), but the percent is owner only
-- (team.manage): column grants replace the table grant, so a token can't select tech_percent.
-- Only the definer functions below read it.
revoke select on jobs.job_types from authenticated;
grant select (id, business_id, key, name, icon, duration_minutes, price_min_cents,
              price_max_cents, fields, sort, trade_pack, created_at, updated_at, deleted_at,
              replaced_by) on jobs.job_types
  to authenticated;

-- The percent of the newest version of a job type (replaced_by followed to the end), so a percent
-- set after a rename counts for open jobs made before it. Null: none set. Only the definer
-- functions below call it.
create function jobs.job_type_percent(business uuid, job_type uuid) returns smallint
language sql stable security definer set search_path = '' as $$
  with recursive versions as (
    select t.id, t.replaced_by, t.tech_percent, 0 as depth
      from jobs.job_types t
     where t.id = job_type_percent.job_type and t.business_id = job_type_percent.business
    union all
    select t.id, t.replaced_by, t.tech_percent, v.depth + 1
      from versions v
      join jobs.job_types t on t.business_id = job_type_percent.business and t.id = v.replaced_by
     where v.depth < 50 -- a cycle guard: replaced_by should never loop, but never spin forever
  )
  select v.tech_percent from versions v order by v.depth desc limit 1
$$;

revoke execute on function jobs.job_type_percent(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- Sets (or clears with null) a live job type's percent, in place: no new version, the id stays.
-- Answers {outcome}: changed {job_type_id, name, tech_percent} | not_found (missing, another
-- business's, archived, or replaced by a newer version) | invalid_percent. The same percent again
-- writes nothing, so the audit log gets no empty row.
create function jobs.set_job_type_percent(business uuid, job_type uuid, percent smallint)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.job_types;
begin
  if not platform.can(set_job_type_percent.business, 'team.manage') then
    -- Same answer for another business, a removed one and a member without the action.
    raise exception 'only someone who manages the team can set split percents'
      using errcode = 'insufficient_privilege';
  end if;

  -- The API checks this too; here a direct caller gets an outcome, not a raw check error.
  if percent is not null and percent not between 0 and 100 then
    return jsonb_build_object('outcome', 'invalid_percent');
  end if;

  -- A replaced version is archived too (deleted_at set), so this leaves it out.
  select * into current from jobs.job_types t
   where t.id = set_job_type_percent.job_type and t.business_id = set_job_type_percent.business
     and t.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  if current.tech_percent is distinct from percent then
    update jobs.job_types t set tech_percent = percent where t.id = current.id;
  end if;

  return jsonb_build_object('outcome', 'changed', 'job_type_id', current.id,
                            'name', current.name, 'tech_percent', percent);
end
$$;

-- The live job types' percents, in jobs.list_job_types order. Owner only (product-spec 8.6).
-- Answers [{job_type_id, name, tech_percent}].
create function jobs.job_type_percents(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(job_type_percents.business, 'team.manage') then
    raise exception 'only someone who manages the team can read split percents'
      using errcode = 'insufficient_privilege';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'job_type_id', t.id, 'name', t.name, 'tech_percent', t.tech_percent)
             order by t.sort, t.key), '[]')
      from jobs.job_types t
     where t.business_id = job_type_percents.business and t.deleted_at is null);
end
$$;

revoke execute on function jobs.set_job_type_percent(uuid, uuid, smallint),
                           jobs.job_type_percents(uuid)
  from public, anon, authenticated, service_role;
grant execute on function jobs.set_job_type_percent(uuid, uuid, smallint),
                          jobs.job_type_percents(uuid)
  to jovi_api;

-- From 20261215214000_edit_job_types.sql, now the new version keeps the old row's tech_percent.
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
                              price_max_cents, fields, sort, trade_pack, tech_percent)
  values (current.business_id, current.key, wanted.name, current.icon, current.duration_minutes,
          wanted.price_min_cents, wanted.price_max_cents, current.fields, current.sort,
          current.trade_pack, current.tech_percent)
  returning * into saved;
  update jobs.job_types t set replaced_by = saved.id where t.id = current.id;
  return jsonb_build_object('outcome', 'edited', 'job_type', jobs.job_type_answer(saved));
end
$$;

-- From 20261215073000_job_percent.sql, now with the job type percent.
-- What the API needs to split, with the job locked: the tech and the four percents.
-- Answers {outcome}: ready {tech_id, tech_percent, business_percent, job_percent,
-- job_type_percent} | not_found | illegal.
create or replace function jobs.close_view(business uuid, job uuid, result text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  checked jsonb := jobs.close_check(close_view.business, close_view.job, close_view.result);
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  -- close_check locked the row, so these are the percents the close will use.
  return (select jsonb_build_object('outcome', 'ready', 'tech_id', checked -> 'tech_id',
                                    'job_percent', j.job_percent,
                                    'job_type_percent',
                                    jobs.job_type_percent(j.business_id, j.job_type_id))
            from jobs.jobs j where j.id = close_view.job)
         || identity.split_percents(close_view.business, (checked ->> 'tech_id')::uuid);
end
$$;

-- From 20261215073000_job_percent.sql, now with the job type percent. ledger.close_preview_view
-- answers what this answers.
-- Answers {outcome}: ready {tech_id, tech_percent, business_percent, job_percent,
-- job_type_percent} | not_found | illegal.
create or replace function jobs.close_peek(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(close_peek.business, 'job.close') then
    raise exception 'only someone who closes jobs can preview a close'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = close_peek.job and j.business_id = close_peek.business and j.deleted_at is null;
  if not found or (current.tech_id is distinct from auth.uid()
                   and not platform.can(close_peek.business, 'job.view_all')) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status <> 'arrived' then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object('outcome', 'ready', 'tech_id', current.tech_id,
                            'job_percent', current.job_percent,
                            'job_type_percent',
                            jobs.job_type_percent(current.business_id, current.job_type_id))
         || identity.split_percents(close_peek.business, current.tech_id);
end
$$;

-- From 20261219163000_job_percent_preview.sql, now with the job type percent.
-- Answers {outcome}: ready {job_percent, job_type_percent, tech_percent, business_percent,
-- tech_name, quoted_price_cents, parts_cents} | not_found | illegal.
create or replace function jobs.job_percent_peek(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved jobs.jobs;
begin
  if not platform.can(job_percent_peek.business, 'team.manage') then
    raise exception 'only someone who manages the team can preview a job percent'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from jobs.jobs j
   where j.id = job_percent_peek.job and j.business_id = job_percent_peek.business
     and j.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if saved.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object(
    'outcome', 'ready', 'job_percent', saved.job_percent,
    'job_type_percent', jobs.job_type_percent(saved.business_id, saved.job_type_id),
    'tech_name', case when saved.tech_id is not null
                      then identity.member_name(saved.business_id, saved.tech_id) end,
    'quoted_price_cents', saved.quoted_price_cents,
    'parts_cents', (select coalesce(sum(p.cost_cents), 0) from jobs.job_parts p
                     where p.business_id = saved.business_id and p.job_id = saved.id))
    || identity.split_percents(saved.business_id, saved.tech_id);
end
$$;
