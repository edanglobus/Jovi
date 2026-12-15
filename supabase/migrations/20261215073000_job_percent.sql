-- B65: the owner's split percent on one job. Close and the close preview pick it before the
-- tech's percent and the business default. Spec: agent-os/specs/2026-12-15-0628-job-percent
-- null (the default) follows the tech's percent, else the default, as before. tech_percent stays
-- "the percent this close used", so corrections after close keep using it.

alter table jobs.jobs add column job_percent smallint check (job_percent between 0 and 100);
insert into audit.columns (table_name, column_name, personal) values ('jobs.jobs', 'job_percent', false);

-- Sets (or clears with null) the percent of one open job. Locks the job like jobs.close_check, so
-- a close either sees the new percent or this call waits and then sees the job closed.
-- Answers {outcome: 'changed', business_id, job_id, job_percent} | not_found | illegal |
-- invalid_percent. The same percent again changes nothing, so the audit log gets no empty row.
create function jobs.set_job_percent(business uuid, job uuid, percent smallint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(set_job_percent.business, 'team.manage') then
    -- Same answer for another business, a removed one and a member without the action.
    raise exception 'only someone who manages the team can change a job percent'
      using errcode = 'insufficient_privilege';
  end if;

  -- The API checks this too; here a direct caller gets an outcome, not a raw check error.
  if percent is not null and percent not between 0 and 100 then
    return jsonb_build_object('outcome', 'invalid_percent');
  end if;

  select * into current from jobs.jobs j
   where j.id = set_job_percent.job and j.business_id = set_job_percent.business
     and j.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- A closed job keeps the percent it closed with (only B17 and B69 change a closed job).
  if current.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'illegal');
  end if;

  if current.job_percent is distinct from percent then
    update jobs.jobs j set job_percent = percent where j.id = current.id;
  end if;

  return jsonb_build_object('outcome', 'changed', 'business_id', current.business_id,
                            'job_id', current.id, 'job_percent', percent);
end
$$;

revoke execute on function jobs.set_job_percent(uuid, uuid, smallint)
  from public, anon, authenticated, service_role;
grant execute on function jobs.set_job_percent(uuid, uuid, smallint) to jovi_api;

-- From 20261214040000_close_job.sql, now with the job percent.
-- What the API needs to split, with the job locked: the tech and the three percents.
-- Answers {outcome}: ready {tech_id, tech_percent, business_percent, job_percent} | not_found | illegal.
create or replace function jobs.close_view(business uuid, job uuid, result text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  checked jsonb := jobs.close_check(close_view.business, close_view.job, close_view.result);
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  -- close_check locked the row, so this is the percent the close will use.
  return jsonb_build_object('outcome', 'ready', 'tech_id', checked -> 'tech_id',
                            'job_percent', (select j.job_percent from jobs.jobs j
                                             where j.id = close_view.job))
         || identity.split_percents(close_view.business, (checked ->> 'tech_id')::uuid);
end
$$;

-- From 20261214210500_close_preview.sql, now with the job percent. ledger.close_preview_view
-- answers what this answers.
-- Answers {outcome}: ready {tech_id, tech_percent, business_percent, job_percent} | not_found | illegal.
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
                            'job_percent', current.job_percent)
         || identity.split_percents(close_peek.business, current.tech_id);
end
$$;
