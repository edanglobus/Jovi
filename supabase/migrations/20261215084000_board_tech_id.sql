-- B149: the board row carries tech_id, so the app marks In progress rows of unavailable techs.
-- Spec: agent-os/specs/2026-12-15-0800-unavailable-mark

-- One board row: no address, phone or customer. Additive: tech_id next to tech_name.
create or replace function jobs.board_row(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'number', saved.number, 'status', saved.status, 'urgent', saved.urgent,
    'scheduled_at', saved.scheduled_at,
    'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon) from jobs.job_types t
                  where t.business_id = saved.business_id and t.id = saved.job_type_id),
    'tech_id', saved.tech_id,
    'tech_name', case when saved.tech_id is not null
                      then identity.member_name(saved.business_id, saved.tech_id) end,
    'since', case when saved.closed_at is not null then saved.closed_at
                  when saved.tech_id is not null then saved.status_changed_at
                  else saved.created_at end,
    'offered_to', case when saved.status = 'offered'
                       then cardinality(dispatch.open_offer_tech_ids(saved.business_id, saved.id))
                       else 0 end,
    'amount_cents', case when saved.status = 'done' then saved.amount_cents end)
$$;

revoke execute on function jobs.board_row(jobs.jobs) from public, anon, authenticated, service_role;
