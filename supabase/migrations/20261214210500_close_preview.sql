-- B90 close split preview: the job's tech and percents for a done close, through the same check
-- close runs (who may close, which job, arrived). Writes nothing; the API splits.
-- Spec: agent-os/specs/2026-12-14-2105-close-split-preview

-- Answers {outcome}: ready {tech_id, tech_percent, business_percent} | not_found | illegal.
-- jobs.close_view locks the job row for this short transaction, the same lock order as close.
create function ledger.close_preview_view(business uuid, job uuid) returns jsonb
language sql security definer set search_path = '' as $$
  select jobs.close_view(close_preview_view.business, close_preview_view.job, 'done')
$$;

revoke execute on function ledger.close_preview_view(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function ledger.close_preview_view(uuid, uuid) to jovi_api;
