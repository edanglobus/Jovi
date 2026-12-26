-- B654: the page behind a job's link: open it, accept with the last 4 digits, say no.
-- Spec: agent-os/specs/2026-12-25-2200-job-by-link/b654.md
-- Lock order everywhere: phone, person, job, offer, link.

set local lock_timeout = '5s';

-- 1. What Accept leaves on the link.

alter table dispatch.job_links
  add column accepted_at timestamptz,
  -- The job's own percent before Accept (null: none), to put back when the job leaves them. Not on
  -- job_offers: whoever only assigns jobs reads those, and must not read a percent.
  add column job_percent_before smallint,
  add constraint job_links_job_percent_before_check check (job_percent_before between 0 and 100),
  add constraint job_links_before_with_accept check (job_percent_before is null or accepted_at is not null),
  add constraint job_links_accepted_no_end check (accepted_at is null or ends_at is null);
insert into audit.columns (table_name, column_name, personal) values
  ('dispatch.job_links', 'accepted_at', false),
  ('dispatch.job_links', 'job_percent_before', false);

-- 2. Small parts. Granted to no one.

-- Sets the job's own percent and answers the one it had. A closed job keeps its own. Checks no right.
create function jobs.swap_job_percent(business uuid, job uuid, percent smallint) returns smallint
language plpgsql set search_path = '' as $$
declare
  current jobs.jobs;
begin
  select * into current from jobs.jobs j
   where j.business_id = swap_job_percent.business and j.id = swap_job_percent.job
     and j.deleted_at is null
     for update;
  if current.status not in ('done', 'canceled')
     and current.job_percent is distinct from swap_job_percent.percent then
    update jobs.jobs j set job_percent = swap_job_percent.percent where j.id = current.id;
  end if;
  return current.job_percent;
end
$$;

-- The percent a close would use now, in the order of pickSplitPercent (ledger). The job's own is set
-- at Accept; the rest counts when the owner cleared it.
create function jobs.percent_now(business uuid, job uuid) returns smallint
language sql stable set search_path = '' as $$
  select coalesce(j.job_percent, jobs.job_type_percent(j.business_id, j.job_type_id),
                  (s.percents ->> 'tech_percent')::smallint, (s.percents ->> 'business_percent')::smallint)
    from jobs.jobs j
    cross join lateral (select identity.split_percents(j.business_id, j.tech_id) as percents) s
   where j.business_id = percent_now.business and j.id = percent_now.job and j.deleted_at is null
$$;

-- Holds the person, so a removal waits, and answers their phone. Null once removed.
create function identity.hold_outside_tech(business uuid, person uuid) returns text
language sql set search_path = '' as $$
  select o.phone from identity.outside_techs o
   where o.business_id = hold_outside_tech.business and o.user_id = hold_outside_tech.person
     for share
$$;

-- As 20261227000100, and the length.
create or replace function dispatch.link_facts(business uuid, job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('job_type', t.name, 'city', p.city, 'postal_code', p.postal_code,
                            'starts_at', j.scheduled_at, 'duration_minutes', j.duration_minutes,
                            'time_zone', identity.business_time_zone(j.business_id))
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
    left join jobs.job_places p on p.business_id = j.business_id and p.job_id = j.id
   where j.business_id = link_facts.business and j.id = link_facts.job and j.deleted_at is null
$$;

-- The one place that decides what a link shows. A state that shows no job gets no facts, so the page
-- can't leak them by a mistake.
create function dispatch.link_view(link dispatch.job_links, cookie_hash bytea) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  business jsonb := identity.business_for_receipt(link.business_id);
  job_status text := (select j.status from jobs.jobs j
                       where j.business_id = link.business_id and j.id = link.job_id
                         and j.deleted_at is null);
  state text;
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
  return jsonb_build_object(
    'state', state,
    'business_id', case when business is not null then link.business_id end,
    'business', business,
    'logo_id', case when business is not null then files.current_logo(link.business_id) end,
    'facts', case when state in ('waiting', 'taken') then
               dispatch.link_facts(link.business_id, link.job_id) || jsonb_build_object(
                 -- After Accept the owner can change it on the job; the link keeps what was offered.
                 'tech_percent', case when state = 'taken'
                                      then jobs.percent_now(link.business_id, link.job_id)
                                      else link.tech_percent end,
                 'name', identity.member_name(link.business_id, link.tech_id)) end,
    'was_taken', link.accepted_at is not null,
    'tries_left', null);
end
$$;

-- The caller of all three doors is the page: nobody is signed in, and hashes are SHA-256.
create function dispatch.check_page_call(hashes bytea[]) returns void
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'only the page of a job link calls this' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from unnest(check_page_call.hashes) h where h is null or length(h) <> 32) then
    raise exception 'a hash is 32 bytes' using errcode = 'invalid_parameter_value';
  end if;
end
$$;

-- 3. The page's doors.

create function dispatch.job_link_page(token_hash bytea, cookie_hash bytea) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  link dispatch.job_links;
begin
  perform dispatch.check_page_call(
    array_remove(array[job_link_page.token_hash, job_link_page.cookie_hash], null));
  select * into link from dispatch.job_links l where l.token_hash = job_link_page.token_hash;
  return dispatch.link_view(link, job_link_page.cookie_hash);
end
$$;

-- Takes the job, or ties the browser to a taken one. A wrong try must be saved, so it is an answer
-- and never an exception.
create function dispatch.accept_job_link(token_hash bytea, cookie_hash bytea, digits text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  link dispatch.job_links;
  view jsonb;
  phone text;
  percent_before smallint;
begin
  perform dispatch.check_page_call(array[accept_job_link.token_hash, accept_job_link.cookie_hash]);
  if accept_job_link.digits is null or accept_job_link.digits !~ '^[0-9]{4}$' then
    raise exception 'the digits are 4 numbers' using errcode = 'invalid_parameter_value';
  end if;
  select * into link from dispatch.job_links l where l.token_hash = accept_job_link.token_hash;
  view := dispatch.link_view(link, accept_job_link.cookie_hash);
  -- A link that is over or tied never opens again: no lock needed.
  if view ->> 'state' not in ('waiting', 'new_browser') then
    return view;
  end if;

  phone := identity.hold_outside_tech(link.business_id, link.tech_id);
  perform jobs.dispatch_view(link.business_id, link.job_id); -- locks the job
  -- Read again: every writer of a link holds its job, so this is final.
  select * into link from dispatch.job_links l where l.token_hash = accept_job_link.token_hash;
  view := dispatch.link_view(link, accept_job_link.cookie_hash);
  if view ->> 'state' not in ('waiting', 'new_browser') then
    return view;
  end if;

  if accept_job_link.digits is distinct from right(phone, 4) then
    -- No actor: we don't know who pressed.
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

  if view ->> 'state' = 'new_browser' then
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

create function dispatch.decline_job_link(token_hash bytea) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  link dispatch.job_links;
begin
  perform dispatch.check_page_call(array[decline_job_link.token_hash]);
  select * into link from dispatch.job_links l where l.token_hash = decline_job_link.token_hash;
  if dispatch.link_view(link, null) ->> 'state' <> 'waiting' then
    return dispatch.link_view(link, null);
  end if;
  perform jobs.dispatch_view(link.business_id, link.job_id); -- locks the job
  select * into link from dispatch.job_links l where l.token_hash = decline_job_link.token_hash;
  if dispatch.link_view(link, null) ->> 'state' = 'waiting' then
    -- The trigger on the offer ends the link.
    update dispatch.job_offers o set answer = 'declined', answered_at = now()
     where o.id = link.offer_id and o.answer is null;
    perform dispatch.need_tech_again(link.business_id, link.job_id);
    select * into link from dispatch.job_links l where l.id = link.id;
  end if;
  return dispatch.link_view(link, null);
end
$$;

revoke all on function jobs.swap_job_percent(uuid, uuid, smallint), jobs.percent_now(uuid, uuid),
  identity.hold_outside_tech(uuid, uuid), dispatch.link_view(dispatch.job_links, bytea),
  dispatch.check_page_call(bytea[]), dispatch.job_link_page(bytea, bytea),
  dispatch.accept_job_link(bytea, bytea, text), dispatch.decline_job_link(bytea)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function dispatch.job_link_page(bytea, bytea) to jovi_api;
grant execute on function dispatch.accept_job_link(bytea, bytea, text) to jovi_api;
grant execute on function dispatch.decline_job_link(bytea) to jovi_api;

-- 4. What changes around it.

-- As 20261227000100, and a job that leaves an outside tech gets its own percent back.
create or replace function dispatch.end_links_with_offer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  newest dispatch.job_links;
begin
  if new.answer = 'accepted' then
    update dispatch.job_links l set ends_at = null
     where l.offer_id = new.id and l.ended_at is null;
    return null;
  end if;
  update dispatch.job_links l
     set ended_at = now(),
         end_reason = case new.answer
           when 'declined' then 'said_no'
           when 'handed_back' then 'given_back'
           when 'canceled' then 'canceled'
           else case when old.answer = 'accepted' then 'taken_back'
                     when jobs.has_tech(new.business_id, new.job_id) then 'someone_else'
                     else 'stopped' end
         end
   where l.offer_id = new.id and l.ended_at is null;
  -- The job left them: its percent is again what it was before Accept, also when the link stopped
  -- first. A canceled job keeps its percent, as nobody can take it again.
  if old.answer = 'accepted' and new.answer in ('taken', 'handed_back') then
    select * into newest from dispatch.job_links l where l.offer_id = new.id order by l.id desc limit 1;
    if newest.accepted_at is not null then
      perform jobs.swap_job_percent(new.business_id, new.job_id, newest.job_percent_before);
    end if;
  end if;
  return null;
end
$$;

-- As 20261227000100, but it needs both rights: the page shows the share, and a new link is a way in as
-- that person. It carries what Accept left, so the percent can still go back.
create or replace function dispatch.renew_link(business uuid, job uuid, link uuid, token_hash bytea)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  old_link dispatch.job_links;
  made dispatch.job_links;
begin
  if not (platform.can(renew_link.business, 'team.manage')
          and platform.can(renew_link.business, 'job.assign')) then
    raise exception 'only someone who manages the team and assigns jobs can make a new link'
      using errcode = 'insufficient_privilege';
  end if;
  current := jobs.dispatch_view(renew_link.business, renew_link.job);
  select * into old_link from dispatch.job_links l
   where l.business_id = renew_link.business and l.job_id = renew_link.job and l.id = renew_link.link
     and not exists (select 1 from dispatch.job_links newer
                      where newer.offer_id = l.offer_id and newer.id > l.id)
     for update;
  if current is null or old_link.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current ->> 'status' in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'job_closed');
  end if;
  if (current ->> 'tech_id')::uuid <> old_link.tech_id then
    return jsonb_build_object('outcome', 'link_not_theirs');
  end if;
  -- 5 wrong tries stop the link of a taken job, never the job: it can have a new one.
  if (old_link.ended_at is not null or old_link.ends_at <= now())
     and not (old_link.end_reason = 'wrong_digits' and old_link.accepted_at is not null
              and current ->> 'tech_id' is not null) then
    return jsonb_build_object('outcome', 'link_ended');
  end if;

  update dispatch.job_links l set ended_at = now(), end_reason = 'replaced'
   where l.id = old_link.id and l.ended_at is null;
  insert into dispatch.job_links (business_id, job_id, offer_id, tech_id, tech_percent, token_hash,
                                  made_by, ends_at, accepted_at, job_percent_before)
    values (old_link.business_id, old_link.job_id, old_link.offer_id, old_link.tech_id,
            old_link.tech_percent, renew_link.token_hash, auth.uid(),
            case when old_link.ends_at is not null
                 then dispatch.link_ends_at(renew_link.business, renew_link.job) end,
            old_link.accepted_at, old_link.job_percent_before)
    returning * into made;
  return jsonb_build_object('outcome', 'made', 'link', dispatch.link_answer(made),
                            'facts', dispatch.link_facts(renew_link.business, renew_link.job));
end
$$;

create or replace function dispatch.renew_link_again(business uuid, job uuid, link uuid, token_hash bytea)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not (platform.can(renew_link_again.business, 'team.manage')
          and platform.can(renew_link_again.business, 'job.assign')) then
    raise exception 'only someone who manages the team and assigns jobs can make a new link'
      using errcode = 'insufficient_privilege';
  end if;
  return dispatch.swap_link_token(renew_link_again.business, renew_link_again.job,
                                  renew_link_again.link, renew_link_again.token_hash);
end
$$;
