-- B655: the job behind a link, until it is closed: the customer, I'm on my way, I've arrived, give back.
-- Spec: agent-os/specs/2026-12-25-2200-job-by-link/b655.md
-- Lock order everywhere: phone, person, job, offer, link.

set local lock_timeout = '5s';

-- 1. Small parts. Granted to no one.

-- A job as the person who holds it reads it with no app: null once they don't, or once it is closed.
-- No role's right opens the customer here, only holding the open job.
create function jobs.held_job_as(business uuid, job uuid, person uuid) returns jsonb
language sql stable set search_path = '' as $$
  select platform.need_person(held_job_as.person);
  select jsonb_build_object(
           'status', j.status,
           'customer', jobs.held_contact_as(j.business_id, j.id, held_job_as.person),
           'address', j.address, 'notes', j.notes, 'fields', jobs.custom_field_list(j),
           'quoted_price_cents', j.quoted_price_cents, 'tax_basis_points', j.tax_basis_points)
    from jobs.jobs j
   where j.business_id = held_job_as.business and j.id = held_job_as.job and j.deleted_at is null
     and jobs.sees_customer_as(j, held_job_as.person, '{}')
$$;

-- As 20261227120000, and the job itself in the browser that has it.
create or replace function dispatch.link_view(link dispatch.job_links, cookie_hash bytea) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  business jsonb := identity.business_for_receipt(link.business_id);
  job_status text := (select j.status from jobs.jobs j
                       where j.business_id = link.business_id and j.id = link.job_id
                         and j.deleted_at is null);
  state text;
  percent smallint := link.tech_percent;
  held jsonb;
begin
  state := case
    when link.id is null then 'not_found'
    when business is null or job_status is null then 'ended'
    when link.ended_at is not null then link.end_reason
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
    'was_taken', link.accepted_at is not null,
    'tries_left', null);
end
$$;

-- The one place for the steps of a press: find the link, hold its person and job, read it again. The
-- caller goes on only when the state of `view` is in `states`; else `view` is the answer.
create function dispatch.hold_link(
  token_hash bytea, cookie_hash bytea, states text[],
  out link dispatch.job_links, out view jsonb, out phone text
)
language plpgsql set search_path = '' as $$
begin
  select * into link from dispatch.job_links l where l.token_hash = hold_link.token_hash;
  view := dispatch.link_view(link, hold_link.cookie_hash);
  -- A link that is over or tied never opens again: no lock needed.
  if view ->> 'state' <> all (hold_link.states) then
    return;
  end if;
  phone := identity.hold_outside_tech(link.business_id, link.tech_id);
  perform jobs.dispatch_view(link.business_id, link.job_id); -- locks the job
  -- Read again: every writer of a link holds its job, so this is final.
  select * into link from dispatch.job_links l where l.token_hash = hold_link.token_hash;
  view := dispatch.link_view(link, hold_link.cookie_hash);
end
$$;

-- 2. The doors of 20261227120000, on hold_link.

create or replace function dispatch.accept_job_link(token_hash bytea, cookie_hash bytea, digits text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  held record;
  link dispatch.job_links;
  percent_before smallint;
begin
  perform dispatch.check_page_call(array[accept_job_link.token_hash, accept_job_link.cookie_hash]);
  if accept_job_link.digits is null or accept_job_link.digits !~ '^[0-9]{4}$' then
    raise exception 'the digits are 4 numbers' using errcode = 'invalid_parameter_value';
  end if;
  select * into held from dispatch.hold_link(
    accept_job_link.token_hash, accept_job_link.cookie_hash, array['waiting', 'new_browser']);
  if held.view ->> 'state' not in ('waiting', 'new_browser') then
    return held.view;
  end if;
  link := held.link;

  if accept_job_link.digits is distinct from right(held.phone, 4) then
    -- No actor: we don't know who pressed. A wrong try must be saved, so it is an answer and never an
    -- exception.
    update dispatch.job_links l
       set wrong_tries = l.wrong_tries + 1,
           ended_at = case when l.wrong_tries = 4 then now() end,
           end_reason = case when l.wrong_tries = 4 then 'wrong_digits' end
     where l.id = link.id
    returning * into link;
    if link.ended_at is null then
      return dispatch.link_view(link, accept_job_link.cookie_hash)
             || jsonb_build_object('tries_left', 5 - link.wrong_tries);
    end if;
    -- Of a taken job only the link stops: a stranger with it must not take the work away.
    if link.ends_at is not null then
      update dispatch.job_offers o set answer = 'taken', answered_at = now()
       where o.id = link.offer_id and o.answer is null;
      perform dispatch.need_tech_again(link.business_id, link.job_id);
    end if;
    return dispatch.link_view(link, accept_job_link.cookie_hash);
  end if;

  if held.view ->> 'state' = 'new_browser' then
    perform platform.act_as(link.tech_id);
    update dispatch.job_links l set cookie_hash = accept_job_link.cookie_hash where l.id = link.id;
    perform platform.stop_acting();
  elsif dispatch.accept_offer_as(link.business_id, link.job_id, link.tech_id) ->> 'outcome' = 'accepted' then
    -- The core stopped acting at its end; these rows are theirs too.
    perform platform.act_as(link.tech_id);
    percent_before := jobs.swap_job_percent(link.business_id, link.job_id, link.tech_percent);
    update dispatch.job_links l
       set cookie_hash = accept_job_link.cookie_hash, accepted_at = now(),
           job_percent_before = percent_before
     where l.id = link.id;
    perform platform.stop_acting();
  end if;
  select * into link from dispatch.job_links l where l.id = link.id;
  return dispatch.link_view(link, accept_job_link.cookie_hash);
end
$$;

-- A no asks for no cookie. It holds the person too, so every press locks in the same order.
create or replace function dispatch.decline_job_link(token_hash bytea) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  held record;
  link dispatch.job_links;
begin
  perform dispatch.check_page_call(array[decline_job_link.token_hash]);
  select * into held from dispatch.hold_link(decline_job_link.token_hash, null, array['waiting']);
  if held.view ->> 'state' <> 'waiting' then
    return held.view;
  end if;
  link := held.link;
  -- The trigger on the offer ends the link.
  update dispatch.job_offers o set answer = 'declined', answered_at = now()
   where o.id = link.offer_id and o.answer is null;
  perform dispatch.need_tech_again(link.business_id, link.job_id);
  select * into link from dispatch.job_links l where l.id = link.id;
  return dispatch.link_view(link, null);
end
$$;

-- 3. The new doors. They only find, hold and call: the rules, the actor, the events and the notices are
-- in the cores. What the core said is read from the view after it, so no outcome is passed on.

-- I'm on my way, or I've arrived. A step the job can't take changes nothing.
create function dispatch.move_job_link(token_hash bytea, cookie_hash bytea, to_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  held record;
  link dispatch.job_links;
begin
  -- A missing cookie is no error: the view says it is another browser.
  perform dispatch.check_page_call(
    array[move_job_link.token_hash] || array_remove(array[move_job_link.cookie_hash], null));
  select * into held from dispatch.hold_link(
    move_job_link.token_hash, move_job_link.cookie_hash, array['taken']);
  if held.view ->> 'state' <> 'taken' then
    return held.view;
  end if;
  link := held.link;
  perform jobs.move_status_as(link.business_id, link.job_id, link.tech_id, move_job_link.to_status,
                              null, null, null);
  return dispatch.link_view(link, move_job_link.cookie_hash);
end
$$;

-- Still `taken` in the answer: they had arrived, and nothing changed.
create function dispatch.give_back_job_link(token_hash bytea, cookie_hash bytea, reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  held record;
  link dispatch.job_links;
begin
  perform dispatch.check_page_call(
    array[give_back_job_link.token_hash] || array_remove(array[give_back_job_link.cookie_hash], null));
  select * into held from dispatch.hold_link(
    give_back_job_link.token_hash, give_back_job_link.cookie_hash, array['taken']);
  if held.view ->> 'state' <> 'taken' then
    return held.view;
  end if;
  link := held.link;
  perform dispatch.hand_back_as(link.business_id, link.job_id, link.tech_id, give_back_job_link.reason);
  -- Read again: the trigger on the offer ended it.
  select * into link from dispatch.job_links l where l.id = link.id;
  return dispatch.link_view(link, give_back_job_link.cookie_hash);
end
$$;

revoke all on function jobs.held_job_as(uuid, uuid, uuid), dispatch.hold_link(bytea, bytea, text[]),
  dispatch.move_job_link(bytea, bytea, text), dispatch.give_back_job_link(bytea, bytea, text)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function dispatch.move_job_link(bytea, bytea, text) to jovi_api;
grant execute on function dispatch.give_back_job_link(bytea, bytea, text) to jovi_api;

comment on function dispatch.end_links_with_offer() is
  'Ends the working link when its offer is answered. A percent the owner changed after Accept is the deal with that person: when the job leaves them it gets back the percent from before Accept (#972).';
