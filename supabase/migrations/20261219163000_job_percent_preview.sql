-- B187: the owner sets and sees one open job's tech share on the phone (Owner job, Tech share
-- sheet). Spec: agent-os/specs/2026-12-19-0335-job-percent-screens

-- An open job's tech share, for someone who manages the team. Same checks as
-- jobs.set_job_percent (live action, same business, not deleted, open) but no row lock: a preview
-- never queues behind a close. Reads only. The tech's own percent and the business default come
-- through identity.split_percents (no tech: tech_percent null). parts_cents: part lines saved on
-- the job, 0 when none. Answers {outcome}: ready {job_percent, tech_percent, business_percent,
-- tech_name, quoted_price_cents, parts_cents} | not_found | illegal.
create function jobs.job_percent_peek(business uuid, job uuid) returns jsonb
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
    'tech_name', case when saved.tech_id is not null
                      then identity.member_name(saved.business_id, saved.tech_id) end,
    'quoted_price_cents', saved.quoted_price_cents,
    'parts_cents', (select coalesce(sum(p.cost_cents), 0) from jobs.job_parts p
                     where p.business_id = saved.business_id and p.job_id = saved.id))
    || identity.split_percents(saved.business_id, saved.tech_id);
end
$$;

revoke execute on function jobs.job_percent_peek(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function jobs.job_percent_peek(uuid, uuid) to jovi_api;

-- From 20261218233300_job_drawer_offers.sql, now with the quoted price and the job percent (null:
-- the tech's percent or the business default counts). Split percents are owner-only (product-spec
-- 8.6): without team.manage the job percent reads null, like the contact without customer.view.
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
