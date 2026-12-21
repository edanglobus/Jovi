-- B316: a done job's saved money for Past job's Money card (spec 2026-12-21-1030-past-job-full).
-- Reads only. Same live check as jobs.job_detail, but a missing right answers not_found so the
-- API never says the job exists. The API takes each side's cut (share less its own parts).
create function jobs.job_money(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved jobs.jobs;
begin
  if not platform.can(job_money.business, 'job.view_all') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select * into saved from jobs.jobs j
   where j.id = job_money.job and j.business_id = job_money.business and j.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if saved.status <> 'done' or saved.amount_cents is null then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object('outcome', 'found', 'money', jsonb_build_object(
    'amount_cents', saved.amount_cents, 'payment_method', saved.payment_method,
    'paid_to', saved.paid_to, 'tech_percent', saved.tech_percent,
    'tech_name', case when saved.tech_id is not null
                      then identity.member_name(saved.business_id, saved.tech_id) end,
    'business_name', identity.business_name(saved.business_id),
    'tech_share_cents', saved.tech_share_cents,
    'business_share_cents', saved.business_share_cents,
    'parts_by_tech_cents', (select coalesce(sum(p.cost_cents), 0) from jobs.job_parts p
                             where p.business_id = saved.business_id and p.job_id = saved.id
                               and p.paid_by = 'tech'),
    'parts_by_business_cents', (select coalesce(sum(p.cost_cents), 0) from jobs.job_parts p
                                 where p.business_id = saved.business_id and p.job_id = saved.id
                                   and p.paid_by = 'business')));
end
$$;
revoke execute on function jobs.job_money(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function jobs.job_money(uuid, uuid) to jovi_api;
