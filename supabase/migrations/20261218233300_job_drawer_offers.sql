-- B255: the job drawer shows who is still asked (open offers) and links to the customer.
-- Spec: agent-os/specs/2026-12-18-1932-web-job-drawer-extras

-- Dispatch door for the job detail (a module reads only its own tables): the offers of a job
-- still waiting for an answer, of techs who may still accept it, oldest first. Granted to no
-- one: only definer functions call it.
create function dispatch.open_offers_of(business uuid, job uuid)
returns table (tech_id uuid, sent_at timestamptz)
language sql stable set search_path = '' as $$
  select o.tech_id, o.sent_at
    from dispatch.job_offers o
   where o.business_id = open_offers_of.business and o.job_id = open_offers_of.job
     and o.answer is null
     and o.tech_id = any (identity.accepter_ids(open_offers_of.business))
$$;

revoke execute on function dispatch.open_offers_of(uuid, uuid)
  from public, anon, authenticated, service_role;

-- One job as someone who sees every job reads it. Needs job.view_all, checked live. The contact
-- (name, phone, address, notes) only with customer.view, and none once the customer is erased.
-- The timeline is every status change, oldest first, with who made it; never the GPS point
-- (ADR 0011). B255 adds the customer's id and the open offers (only while the job is offered),
-- with the tech's name now, oldest first, then name. Answers {outcome}: found {job} | not_found.
create or replace function jobs.job_detail(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved jobs.jobs;
  contact jsonb;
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
  return jsonb_build_object('outcome', 'found', 'job', jsonb_build_object(
    'id', saved.id, 'business_id', saved.business_id, 'number', saved.number,
    'status', saved.status, 'urgent', saved.urgent, 'scheduled_at', saved.scheduled_at,
    'created_at', saved.created_at, 'lead_source', saved.lead_source,
    'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon) from jobs.job_types t
                  where t.business_id = saved.business_id and t.id = saved.job_type_id),
    'tech_id', saved.tech_id,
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
