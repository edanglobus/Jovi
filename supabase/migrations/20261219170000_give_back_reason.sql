-- B198: the owner sees why a tech gave a job back. Spec: agent-os/specs/2026-12-19-0410-give-back-reason

-- The job's newest hand-back as {tech_id, reason, at}, or null. Door for jobs, like
-- dispatch.open_offers_of: invoker, granted to no one, so only definer code (jobs.job_detail) reads it.
create function dispatch.last_hand_back(business uuid, job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('tech_id', h.tech_id, 'reason', h.reason, 'at', h.created_at)
    from dispatch.hand_backs h
   where h.business_id = last_hand_back.business and h.job_id = last_hand_back.job
   order by h.created_at desc, h.id desc
   limit 1
$$;

revoke execute on function dispatch.last_hand_back(uuid, uuid)
  from public, anon, authenticated, service_role;

-- From 20261219163000_job_percent_preview.sql, plus given_back: the newest hand-back while the
-- job waits for a tech again (new or offered, and no status change since moved it elsewhere).
-- The hand-back's own event is before its row's time, so it never hides itself. tech_name is the
-- member name now, null once they left.
create or replace function jobs.job_detail(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved jobs.jobs;
  contact jsonb;
  given_back jsonb;
begin
  if not platform.can(job_detail.business, 'job.view_all') then
    raise exception 'only someone who sees every job reads its detail'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from jobs.jobs j
   where j.id = job_detail.job and j.business_id = job_detail.business and j.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if platform.can(saved.business_id, 'customer.view') then
    contact := customers.contact_by_id(saved.business_id, saved.customer_id);
  end if;
  if saved.status in ('new', 'offered') then
    given_back := dispatch.last_hand_back(saved.business_id, saved.id);
    if given_back is not null and not exists (
         select 1 from jobs.job_events e
          where e.business_id = saved.business_id and e.job_id = saved.id
            and e.occurred_at > (given_back ->> 'at')::timestamptz
            and e.to_status not in ('new', 'offered')) then
      given_back := jsonb_build_object(
        'tech_name', identity.member_name(saved.business_id, (given_back ->> 'tech_id')::uuid),
        'reason', given_back -> 'reason', 'at', given_back -> 'at');
    else
      given_back := null;
    end if;
  end if;
  return jsonb_build_object('outcome', 'found', 'job', jsonb_build_object(
    'id', saved.id, 'business_id', saved.business_id, 'number', saved.number,
    'status', saved.status, 'urgent', saved.urgent, 'scheduled_at', saved.scheduled_at,
    'created_at', saved.created_at, 'lead_source', saved.lead_source,
    'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon) from jobs.job_types t
                  where t.business_id = saved.business_id and t.id = saved.job_type_id),
    'tech_id', saved.tech_id, 'quoted_price_cents', saved.quoted_price_cents,
    'job_percent', case when platform.can(saved.business_id, 'team.manage')
                        then saved.job_percent end,
    'tech_name', case when saved.tech_id is not null
                      then identity.member_name(saved.business_id, saved.tech_id) end,
    'customer', case when contact is not null
                     then contact || jsonb_build_object('id', saved.customer_id,
                                                   'address', saved.address, 'notes', saved.notes)
                     end,
    'open_offers', case when saved.status = 'offered' then (
                     select coalesce(jsonb_agg(jsonb_build_object(
                              'tech_id', o.tech_id, 'tech_name', o.tech_name, 'sent_at', o.sent_at)
                              order by o.sent_at, o.tech_name, o.tech_id), '[]')
                       from (select x.tech_id, x.sent_at,
                                    identity.member_name(saved.business_id, x.tech_id) as tech_name
                               from dispatch.open_offers_of(saved.business_id, saved.id) x) o)
                   else '[]'::jsonb end,
    'given_back', coalesce(given_back, 'null'::jsonb),
    'timeline', (select coalesce(jsonb_agg(jsonb_build_object(
                   'from_status', e.from_status, 'to_status', e.to_status,
                   'by_name', case when e.user_id is not null
                                   then identity.member_name(e.business_id, e.user_id) end,
                   'at', e.occurred_at) order by e.occurred_at, e.id), '[]')
                   from jobs.job_events e
                  where e.business_id = saved.business_id and e.job_id = saved.id)));
end
$$;

revoke execute on function jobs.job_detail(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function jobs.job_detail(uuid, uuid) to jovi_api;
