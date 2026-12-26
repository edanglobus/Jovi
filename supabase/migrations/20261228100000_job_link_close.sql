-- B656: the page of a job's link closes the job and shows its money for 30 days.
-- Spec: agent-os/specs/2026-12-25-2200-job-by-link/b656.md
-- Lock order everywhere: phone, person, job, offer, link.

set local lock_timeout = '5s';

-- 1. Small parts. Granted to no one.

-- The money of a done job, for the person who did it: null for anyone else, and with no split. Only numbers
-- and picks: a new key here must never be text a person typed, as the customer can be in it.
create function jobs.closed_money_as(business uuid, job uuid, person uuid) returns jsonb
language sql stable set search_path = '' as $$
  select platform.need_person(closed_money_as.person);
  select jsonb_build_object(
           'closed_at', j.closed_at, 'amount_cents', j.amount_cents,
           'tax_basis_points', j.tax_basis_points, 'tax_cents', coalesce(j.tax_cents, 0),
           'payment_method', j.payment_method, 'paid_to', j.paid_to,
           'tech_parts_cents', (select coalesce(sum(p.cost_cents), 0) from jobs.job_parts p
                                 where p.business_id = j.business_id and p.job_id = j.id
                                   and p.paid_by = 'tech'),
           'tech_percent', j.tech_percent, 'tech_share_cents', j.tech_share_cents,
           'balance_change_cents', jobs.tech_move_cents(j))
    from jobs.jobs j
   where j.business_id = closed_money_as.business and j.id = closed_money_as.job and j.deleted_at is null
     and j.status = 'done' and j.tech_id = closed_money_as.person and j.tech_share_cents is not null
$$;

-- As 20261227160000, plus the rate a close starts with: the job's own (0 too), else the saved one.
create or replace function jobs.held_job_as(business uuid, job uuid, person uuid) returns jsonb
language sql stable set search_path = '' as $$
  select platform.need_person(held_job_as.person);
  select jsonb_build_object(
           'status', j.status,
           'customer', jobs.held_contact_as(j.business_id, j.id, held_job_as.person),
           'address', j.address, 'notes', j.notes, 'fields', jobs.custom_field_list(j),
           'quoted_price_cents', j.quoted_price_cents, 'tax_basis_points', j.tax_basis_points,
           'start_tax_basis_points',
           coalesce(j.tax_basis_points, identity.saved_tax_rate(j.business_id)))
    from jobs.jobs j
   where j.business_id = held_job_as.business and j.id = held_job_as.job and j.deleted_at is null
     and jobs.sees_customer_as(j, held_job_as.person, '{}')
$$;

-- As 20261227160000, plus the money of a done job in the browser that has it, for 30 days.
create or replace function dispatch.link_view(link dispatch.job_links, cookie_hash bytea) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  business jsonb := identity.business_for_receipt(link.business_id);
  job_status text;
  closed_at timestamptz;
  state text;
  percent smallint := link.tech_percent;
  held jsonb;
  money jsonb;
begin
  select j.status, j.closed_at into job_status, closed_at from jobs.jobs j
   where j.business_id = link.business_id and j.id = link.job_id and j.deleted_at is null;
  state := case
    when link.id is null then 'not_found'
    when business is null or job_status is null then 'ended'
    when link.ended_at is not null then link.end_reason
    -- Before the browser is looked at, so nobody learns that a job was done here. Hours: days follow DST.
    when job_status = 'done' and closed_at <= now() - interval '720 hours' then 'ended'
    -- Whatever the timer did.
    when link.ends_at <= now() then 'ran_out'
    when link.ends_at is not null then 'waiting'
    when link.cookie_hash is null and job_status = 'done' then 'ended'
    when link.cookie_hash is null then 'new_browser'
    when link.cookie_hash is distinct from link_view.cookie_hash then 'other_browser'
    when job_status = 'done' then 'done'
    else 'taken' end;
  if state in ('not_found', 'ended') then
    business := null;
  end if;
  if state = 'taken' then
    -- After Accept the owner can change it on the job; the link keeps what was offered.
    percent := jobs.percent_now(link.business_id, link.job_id);
    held := jobs.held_job_as(link.business_id, link.job_id, link.tech_id)
            || jsonb_build_object('share_changed', percent is distinct from link.tech_percent);
  elsif state = 'done' then
    money := jobs.closed_money_as(link.business_id, link.job_id, link.tech_id)
             || jsonb_build_object('name', identity.member_name(link.business_id, link.tech_id),
                                   'time_zone', identity.business_time_zone(link.business_id));
  end if;
  return jsonb_build_object(
    'state', state,
    'business_id', case when business is not null then link.business_id end,
    'business', business,
    'logo_id', case when business is not null then files.current_logo(link.business_id) end,
    'facts', case when state in ('waiting', 'taken') then
               dispatch.link_facts(link.business_id, link.job_id) || jsonb_build_object(
                 'tech_percent', percent,
                 'name', identity.member_name(link.business_id, link.tech_id)) end,
    'job', held,
    'money', money,
    'was_taken', link.accepted_at is not null,
    'tries_left', null);
end
$$;

-- 2. The doors, as 20261227160000: they only find, hold and call.

-- The view, plus `close`: what the split needs. Writes nothing; it locks because the close reads through it,
-- in the same transaction, right before it saves.
create function dispatch.close_view_job_link(token_hash bytea, cookie_hash bytea) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  held record;
  link dispatch.job_links;
  close_view jsonb;
begin
  -- A missing cookie is no error: the view says it is another browser.
  perform dispatch.check_page_call(
    array[close_view_job_link.token_hash] || array_remove(array[close_view_job_link.cookie_hash], null));
  select * into held from dispatch.hold_link(
    close_view_job_link.token_hash, close_view_job_link.cookie_hash, array['taken']);
  if held.view ->> 'state' = 'taken' then
    link := held.link;
    close_view := jobs.close_view_as(link.business_id, link.job_id, link.tech_id, 'done');
  end if;
  return held.view || jsonb_build_object('close', close_view);
end
$$;

-- Closes the job as done. A job that is not arrived stays as it is, and the view shows it.
create function dispatch.close_job_link(token_hash bytea, cookie_hash bytea, money jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  held record;
  link dispatch.job_links;
begin
  perform dispatch.check_page_call(
    array[close_job_link.token_hash] || array_remove(array[close_job_link.cookie_hash], null));
  if jsonb_typeof(close_job_link.money) is distinct from 'object' then
    raise exception 'a close needs its money' using errcode = 'invalid_parameter_value';
  end if;
  select * into held from dispatch.hold_link(
    close_job_link.token_hash, close_job_link.cookie_hash, array['taken']);
  if held.view ->> 'state' <> 'taken' then
    return held.view;
  end if;
  link := held.link;
  perform jobs.close_job_as(link.business_id, link.job_id, link.tech_id, 'done', close_job_link.money, null);
  return dispatch.link_view(link, close_job_link.cookie_hash);
end
$$;

revoke all on function jobs.closed_money_as(uuid, uuid, uuid),
  dispatch.close_view_job_link(bytea, bytea), dispatch.close_job_link(bytea, bytea, jsonb)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function dispatch.close_view_job_link(bytea, bytea) to jovi_api;
grant execute on function dispatch.close_job_link(bytea, bytea, jsonb) to jovi_api;
