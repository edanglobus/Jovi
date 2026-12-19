-- B90 close split preview: the job's tech and percents for a done close, with the same checks
-- close runs (who may close, which job, arrived). Writes nothing and locks nothing; the API splits.
-- Spec: agent-os/specs/2026-12-14-2105-close-split-preview

-- The jobs module's read-only door for the preview: the checks of jobs.close_check for a done
-- close, without its row lock, so a preview asked every few hundred ms never queues behind or
-- blocks a real close. Close itself still locks and checks again. Granted to no role.
-- Answers {outcome}: ready {tech_id, tech_percent, business_percent} | not_found | illegal.
create function jobs.close_peek(business uuid, job uuid) returns jsonb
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
  return jsonb_build_object('outcome', 'ready', 'tech_id', current.tech_id)
         || identity.split_percents(close_peek.business, current.tech_id);
end
$$;

-- Answers what jobs.close_peek answers.
create function ledger.close_preview_view(business uuid, job uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jobs.close_peek(close_preview_view.business, close_preview_view.job)
$$;

revoke execute on function jobs.close_peek(uuid, uuid), ledger.close_preview_view(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function ledger.close_preview_view(uuid, uuid) to jovi_api;
