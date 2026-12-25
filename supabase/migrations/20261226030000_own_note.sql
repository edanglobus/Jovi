-- A tech sees their own note as theirs (B601). Functions only.
-- Spec: agent-os/specs/2026-12-25-1900-owner-sees-added-by

-- True when the caller added this job and nobody else changed its notes since. Granted to no one.
create function jobs.is_own_note(saved jobs.jobs) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from jobs.tech_adds a
                  where a.business_id = saved.business_id and a.job_id = saved.id
                    and a.added_by = auth.uid())
     and not exists (select 1 from audit.log l
                      where l.business_id = saved.business_id and l.row_id = saved.id
                        and l.action = 'jobs.jobs.update' and 'notes' = any (l.changed_columns)
                        and l.actor_user_id is distinct from auth.uid())
$$;

revoke execute on function jobs.is_own_note(jobs.jobs)
  from public, anon, authenticated, jovi_api, service_role;

-- As 20261223213200, plus is_own_note.
create or replace function jobs.work_view(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  mine jobs.jobs;
  kind jsonb;
  contact jsonb;
begin
  if not platform.can(work_view.business, 'job.update_status') then
    raise exception 'only someone who works jobs reads a work view'
      using errcode = 'insufficient_privilege';
  end if;
  select * into mine from jobs.jobs j
   where j.id = work_view.job and j.business_id = work_view.business and j.deleted_at is null
     and j.tech_id = auth.uid() and j.status in ('accepted', 'on_the_way', 'arrived');
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select jsonb_build_object('name', t.name, 'icon', t.icon) into kind from jobs.job_types t
   where t.business_id = mine.business_id and t.id = mine.job_type_id;
  contact := jobs.contact_seen(mine);
  -- An erased customer (B59) or a lost job type: nothing to work from, not a broken answer.
  if kind is null or contact is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if mine.created_by is distinct from auth.uid() then
    contact := contact || '{"email": null}';
  end if;
  return jsonb_build_object('outcome', 'found', 'job', jobs.job_answer(mine), 'job_type', kind,
    'custom_field_list', jobs.custom_field_list(mine),
    'is_own_note', jobs.is_own_note(mine),
    'customer', contact);
end
$$;
