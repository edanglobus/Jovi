-- B653: send a job by link: the doors, when a link ends, and the timer.
-- Spec: agent-os/specs/2026-12-25-2200-job-by-link/b653.md
-- Lock order everywhere: phone, person, job, offer, link.

set local lock_timeout = '5s';

-- 1. Small answers. Granted to no one.

create function jobs.has_tech(business uuid, job uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from jobs.jobs j
                  where j.business_id = has_tech.business and j.id = has_tech.job
                    and j.tech_id is not null)
$$;

-- When an unanswered link ends: the job's start, but never sooner than 2 hours from now.
create function dispatch.link_ends_at(business uuid, job uuid) returns timestamptz
language sql stable set search_path = '' as $$
  select greatest(jobs.start_of(link_ends_at.business, link_ends_at.job), now() + interval '2 hours')
$$;

-- What the message says of the job. The city and ZIP only of a picked place: a typed address could
-- hold the street.
create function dispatch.link_facts(business uuid, job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('job_type', t.name, 'city', p.city, 'postal_code', p.postal_code,
                            'starts_at', j.scheduled_at,
                            'time_zone', identity.business_time_zone(j.business_id))
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
    left join jobs.job_places p on p.business_id = j.business_id and p.job_id = j.id
   where j.business_id = link_facts.business and j.id = link_facts.job and j.deleted_at is null
$$;

-- The one answer about a link. No share: that needs team.manage, and so does the phone.
create function dispatch.link_answer(link dispatch.job_links) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', link.id, 'tech_id', link.tech_id,
    'name', identity.member_name(link.business_id, link.tech_id),
    'phone', case when platform.can(link.business_id, 'team.manage')
                  then identity.member_phone(link.business_id, link.tech_id) end,
    'state', case when link.ended_at is not null then link.end_reason
                  when link.ends_at is null then 'accepted'
                  else 'waiting' end,
    'made_at', link.created_at, 'ends_at', link.ends_at, 'ended_at', link.ended_at)
$$;

-- 2. When a link ends.

-- An offered job nobody is asked about any more needs a tech again. The caller holds the job.
create function dispatch.need_tech_again(business uuid, job uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from dispatch.job_offers o
                  where o.business_id = need_tech_again.business and o.job_id = need_tech_again.job
                    and o.answer is null) then
    perform jobs.take_back(need_tech_again.job, null, array['offered']);
  end if;
end
$$;

-- The offer decides: its working link follows in the same transaction, whoever answered. A link that
-- ended first (ran out, replaced) keeps its reason.
create function dispatch.end_links_with_offer() returns trigger
language plpgsql security definer set search_path = '' as $$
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
  return null;
end
$$;
create trigger end_links_with_offer after update of answer on dispatch.job_offers
  for each row when (new.answer is not null and new.answer is distinct from old.answer)
  execute function dispatch.end_links_with_offer();

-- For the removal of a person: their waiting offers close, and jobs with no one else asked are new.
create function dispatch.end_links_of(business uuid, person uuid) returns void
language plpgsql set search_path = '' as $$
declare
  one_job uuid;
begin
  for one_job in
    select o.job_id from dispatch.job_offers o
     where o.business_id = end_links_of.business and o.tech_id = end_links_of.person
       and o.answer is null
     order by o.job_id
  loop
    perform jobs.dispatch_view(end_links_of.business, one_job); -- locks the job
    update dispatch.job_offers o set answer = 'taken', answered_at = now()
     where o.business_id = end_links_of.business and o.job_id = one_job
       and o.tech_id = end_links_of.person and o.answer is null;
    perform dispatch.need_tech_again(end_links_of.business, one_job);
  end loop;
end
$$;

-- The job's time changed: the waiting links end by the new time. One past its end stays over.
create function dispatch.move_link_ends(business uuid, job uuid) returns void
language sql set search_path = '' as $$
  update dispatch.job_links l
     set ends_at = dispatch.link_ends_at(move_link_ends.business, move_link_ends.job)
   where l.business_id = move_link_ends.business and l.job_id = move_link_ends.job
     and l.ended_at is null and l.ends_at > now()
$$;

-- The timer. A job someone works on now waits for the next minute.
create function dispatch.end_old_links(max_rows integer) returns void
language plpgsql set search_path = '' as $$
declare
  one record;
  over uuid[];
begin
  for one in
    select due.business_id, due.job_id
      from (select l.business_id, l.job_id from dispatch.job_links l
             where l.ended_at is null and l.ends_at <= now()
             order by l.ends_at limit end_old_links.max_rows) due
     group by due.business_id, due.job_id
     order by due.job_id
  loop
    perform 1 from jobs.jobs j
     where j.business_id = one.business_id and j.id = one.job_id
       for update skip locked;
    continue when not found;
    -- Read again under the lock: it may be accepted, or have a new end.
    with ended as (
      update dispatch.job_links l set ended_at = now(), end_reason = 'ran_out'
       where l.business_id = one.business_id and l.job_id = one.job_id
         and l.ended_at is null and l.ends_at <= now()
      returning l.offer_id)
    select array_agg(e.offer_id) into over from ended e;
    update dispatch.job_offers o set answer = 'taken', answered_at = now()
     where o.id = any (over) and o.answer is null;
    perform dispatch.need_tech_again(one.business_id, one.job_id);
  end loop;
end
$$;
-- Every minute, as the owner. cron.schedule replaces a job of the same name.
select cron.schedule('end-old-job-links', '* * * * *', 'select dispatch.end_old_links(200)');

-- 3. The API's doors. Each checks the right live. A refusal must roll back: the caller throws.

create function dispatch.send_link(
  business uuid, job uuid, person uuid, name text, phone text, percent smallint, token_hash bytea
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  tech jsonb;
  current jsonb;
  offer uuid;
  made dispatch.job_links;
begin
  if not (platform.can(send_link.business, 'team.manage')
          and platform.can(send_link.business, 'job.assign')) then
    raise exception 'only someone who manages the team and assigns jobs can send a job by link'
      using errcode = 'insufficient_privilege';
  end if;
  tech := identity.outside_tech_to_send(send_link.business, send_link.person, send_link.name,
                                        send_link.phone, send_link.percent);
  if tech ->> 'outcome' <> 'ok' then
    return tech;
  end if;
  current := jobs.dispatch_view(send_link.business, send_link.job);
  if current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current ->> 'status' not in ('new', 'offered') then
    return jsonb_build_object('outcome', 'job_not_open');
  end if;

  -- Any closed offer opens again: the owner picked this person by hand.
  insert into dispatch.job_offers as o (business_id, job_id, tech_id, sent_by)
    values (send_link.business, send_link.job, (tech ->> 'tech_id')::uuid, auth.uid())
    on conflict (job_id, tech_id) do update
      set answer = null, answered_at = null, sent_at = clock_timestamp(), sent_by = excluded.sent_by
    returning o.id into offer;
  update dispatch.job_links l set ended_at = now(), end_reason = 'replaced'
   where l.offer_id = offer and l.ended_at is null;
  insert into dispatch.job_links (business_id, job_id, offer_id, tech_id, tech_percent, token_hash,
                                  made_by, ends_at)
    values (send_link.business, send_link.job, offer, (tech ->> 'tech_id')::uuid, send_link.percent,
            send_link.token_hash, auth.uid(), dispatch.link_ends_at(send_link.business, send_link.job))
    returning * into made;
  perform jobs.mark_offered(send_link.job);
  return jsonb_build_object('outcome', 'made', 'link', dispatch.link_answer(made),
                            'facts', dispatch.link_facts(send_link.business, send_link.job));
end
$$;

-- The repeat of a send or a new link: the first answer may be lost, and its link can't be read again.
-- The same row gets a new token, only while nobody used the link. Checks no right: the caller did.
create function dispatch.swap_link_token(business uuid, job uuid, link uuid, token_hash bytea)
returns jsonb language plpgsql set search_path = '' as $$
declare
  current jsonb;
  made dispatch.job_links;
begin
  current := jobs.dispatch_view(swap_link_token.business, swap_link_token.job);
  if current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  update dispatch.job_links l set token_hash = swap_link_token.token_hash
   where l.business_id = swap_link_token.business and l.job_id = swap_link_token.job
     and l.id = swap_link_token.link and l.ended_at is null and l.cookie_hash is null
     and (l.ends_at is null or l.ends_at > now())
     and current ->> 'status' not in ('done', 'canceled')
  returning * into made;
  if not found then
    return jsonb_build_object('outcome', 'link_ended');
  end if;
  return jsonb_build_object('outcome', 'made', 'link', dispatch.link_answer(made),
    'facts', dispatch.link_facts(swap_link_token.business, swap_link_token.job));
end
$$;

create function dispatch.send_link_again(business uuid, job uuid, link uuid, token_hash bytea)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not (platform.can(send_link_again.business, 'team.manage')
          and platform.can(send_link_again.business, 'job.assign')) then
    raise exception 'only someone who manages the team and assigns jobs can send a job by link'
      using errcode = 'insufficient_privilege';
  end if;
  perform jobs.dispatch_view(send_link_again.business, send_link_again.job); -- locks the job
  -- An accepted link was used, so its first answer arrived.
  if exists (select 1 from dispatch.job_links l
              where l.business_id = send_link_again.business and l.job_id = send_link_again.job
                and l.id = send_link_again.link and l.ends_at is null) then
    return jsonb_build_object('outcome', 'link_ended');
  end if;
  return dispatch.swap_link_token(send_link_again.business, send_link_again.job,
                                  send_link_again.link, send_link_again.token_hash);
end
$$;

-- Each person once, by the newest link. Ids are time ordered, made under the job's lock.
create function dispatch.job_links_of(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(job_links_of.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can list its links'
      using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from jobs.jobs j
                  where j.business_id = job_links_of.business and j.id = job_links_of.job
                    and j.deleted_at is null) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found', 'links', (
    select coalesce(jsonb_agg(dispatch.link_answer(l) order by l.id desc), '[]')
      from dispatch.job_links l
     where l.business_id = job_links_of.business and l.job_id = job_links_of.job
       and not exists (select 1 from dispatch.job_links newer
                        where newer.offer_id = l.offer_id and newer.id > l.id)));
end
$$;

create function dispatch.renew_link(business uuid, job uuid, link uuid, token_hash bytea)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  old_link dispatch.job_links;
  made dispatch.job_links;
begin
  if not platform.can(renew_link.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can make a new link'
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
  if old_link.ended_at is not null or old_link.ends_at <= now() then
    return jsonb_build_object('outcome', 'link_ended');
  end if;

  update dispatch.job_links l set ended_at = now(), end_reason = 'replaced' where l.id = old_link.id;
  insert into dispatch.job_links (business_id, job_id, offer_id, tech_id, tech_percent, token_hash,
                                  made_by, ends_at)
    values (old_link.business_id, old_link.job_id, old_link.offer_id, old_link.tech_id,
            old_link.tech_percent, renew_link.token_hash, auth.uid(),
            case when old_link.ends_at is not null
                 then dispatch.link_ends_at(renew_link.business, renew_link.job) end)
    returning * into made;
  return jsonb_build_object('outcome', 'made', 'link', dispatch.link_answer(made),
                            'facts', dispatch.link_facts(renew_link.business, renew_link.job));
end
$$;

create function dispatch.renew_link_again(business uuid, job uuid, link uuid, token_hash bytea)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not platform.can(renew_link_again.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can make a new link'
      using errcode = 'insufficient_privilege';
  end if;
  return dispatch.swap_link_token(renew_link_again.business, renew_link_again.job,
                                  renew_link_again.link, renew_link_again.token_hash);
end
$$;

create function dispatch.stop_link(business uuid, job uuid, link uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  stopped dispatch.job_links;
begin
  if not platform.can(stop_link.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can stop a link'
      using errcode = 'insufficient_privilege';
  end if;
  current := jobs.dispatch_view(stop_link.business, stop_link.job);
  select * into stopped from dispatch.job_links l
   where l.business_id = stop_link.business and l.job_id = stop_link.job and l.id = stop_link.link
     and not exists (select 1 from dispatch.job_links newer
                      where newer.offer_id = l.offer_id and newer.id > l.id);
  if current is null or stopped.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if stopped.ended_at is null then
    if stopped.ends_at is null then
      return jsonb_build_object('outcome', 'already_taken');
    end if;
    -- The trigger on the offer ends the link.
    update dispatch.job_offers o set answer = 'taken', answered_at = now()
     where o.id = stopped.offer_id and o.answer is null;
    perform dispatch.need_tech_again(stop_link.business, stop_link.job);
    select * into stopped from dispatch.job_links l where l.id = stop_link.link;
  end if;
  return jsonb_build_object('outcome', 'stopped', 'link', dispatch.link_answer(stopped));
end
$$;

revoke all on function jobs.has_tech(uuid, uuid), dispatch.link_ends_at(uuid, uuid),
  dispatch.link_facts(uuid, uuid), dispatch.link_answer(dispatch.job_links),
  dispatch.need_tech_again(uuid, uuid), dispatch.end_links_with_offer(),
  dispatch.end_links_of(uuid, uuid), dispatch.move_link_ends(uuid, uuid),
  dispatch.end_old_links(integer),
  dispatch.send_link(uuid, uuid, uuid, text, text, smallint, bytea),
  dispatch.swap_link_token(uuid, uuid, uuid, bytea),
  dispatch.send_link_again(uuid, uuid, uuid, bytea),
  dispatch.job_links_of(uuid, uuid), dispatch.renew_link(uuid, uuid, uuid, bytea),
  dispatch.renew_link_again(uuid, uuid, uuid, bytea), dispatch.stop_link(uuid, uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function dispatch.send_link(uuid, uuid, uuid, text, text, smallint, bytea) to jovi_api;
grant execute on function dispatch.send_link_again(uuid, uuid, uuid, bytea) to jovi_api;
grant execute on function dispatch.job_links_of(uuid, uuid) to jovi_api;
grant execute on function dispatch.renew_link(uuid, uuid, uuid, bytea) to jovi_api;
grant execute on function dispatch.renew_link_again(uuid, uuid, uuid, bytea) to jovi_api;
grant execute on function dispatch.stop_link(uuid, uuid, uuid) to jovi_api;

-- 4. Who reads offers. The answer for members is as before; a person with no login counts while
-- their link works.

create or replace function dispatch.open_offers_of(business uuid, job uuid)
returns table (tech_id uuid, sent_at timestamptz)
language sql stable set search_path = '' as $$
  select o.tech_id, o.sent_at
    from dispatch.job_offers o
   where o.business_id = open_offers_of.business and o.job_id = open_offers_of.job
     and o.answer is null
     and (o.tech_id = any (identity.accepter_ids(open_offers_of.business))
          or exists (select 1 from dispatch.job_links l
                      where l.offer_id = o.id and l.ended_at is null and l.ends_at > now()))
$$;

create or replace function dispatch.open_offer_tech_ids(business uuid, job uuid)
returns uuid[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(o.tech_id order by o.tech_id), '{}')
    from dispatch.job_offers o
   where o.business_id = open_offer_tech_ids.business and o.job_id = open_offer_tech_ids.job
     and o.answer is null
     and (o.tech_id = any (identity.accepter_ids(open_offer_tech_ids.business))
          or exists (select 1 from dispatch.job_links l
                      where l.offer_id = o.id and l.ended_at is null and l.ends_at > now()))
$$;

-- As 20261226220100, and the jobs of closed links need a tech again.
create or replace function identity.erase_outside_tech_data(business uuid, person uuid, at timestamptz)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- The order of erase_member_data: waiting offers close first, then accepted jobs go back.
  perform dispatch.end_links_of(erase_outside_tech_data.business, erase_outside_tech_data.person);
  perform dispatch.unassign_not_started(erase_outside_tech_data.business, erase_outside_tech_data.person);
  -- The last share stays: a number, no person.
  update identity.outside_techs o
     set name = null, phone = null, deleted_at = coalesce(o.deleted_at, erase_outside_tech_data.at)
   where o.business_id = erase_outside_tech_data.business
     and o.user_id = erase_outside_tech_data.person;
  update identity.users u set deleted_at = coalesce(u.deleted_at, erase_outside_tech_data.at)
   where u.id = erase_outside_tech_data.person;
  insert into identity.erased_members (business_id, user_id, erased_at, login_wiped)
  values (erase_outside_tech_data.business, erase_outside_tech_data.person,
          erase_outside_tech_data.at, true)
  on conflict do nothing;
end
$$;

-- As 20261220190000, and a new time moves the end of the waiting links.
create or replace function jobs.edit_job(business uuid, job uuid, changes jsonb, allow_overlap boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
  wanted jobs.jobs;
  notified boolean := false;
  busy uuid[];
  time_moved boolean;
begin
  if not platform.can(edit_job.business, 'job.create')
     or not platform.can(edit_job.business, 'job.view_all') then
    raise exception 'only someone who creates jobs and sees every job can edit one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = edit_job.job and j.business_id = edit_job.business and j.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'illegal');
  end if;

  wanted := current;
  if changes ? 'address' then wanted.address := btrim(changes ->> 'address'); end if;
  if changes ? 'job_type_id' then wanted.job_type_id := (changes ->> 'job_type_id')::uuid; end if;
  if changes ? 'custom_fields' then wanted.custom_fields := changes -> 'custom_fields'; end if;
  if changes ? 'scheduled_at' then
    wanted.scheduled_at := (changes ->> 'scheduled_at')::timestamptz;
  end if;
  if changes ? 'urgent' then wanted.urgent := (changes ->> 'urgent')::boolean; end if;
  if changes ? 'quoted_price_cents' then
    wanted.quoted_price_cents := (changes ->> 'quoted_price_cents')::integer;
  end if;
  if changes ? 'lead_source' then wanted.lead_source := changes ->> 'lead_source'; end if;
  if changes ? 'notes' then wanted.notes := nullif(btrim(changes ->> 'notes'), ''); end if;
  -- Whole minutes only: 90.5 fails the cast; the column check refuses outside 5 to 1440.
  if changes ? 'duration_minutes' then
    wanted.duration_minutes := (changes ->> 'duration_minutes')::smallint;
  end if;

  if changes ? 'job_type_id'
     and wanted.job_type_id is distinct from current.job_type_id
     and not exists (select 1 from jobs.job_types t
                      where t.id = wanted.job_type_id and t.business_id = edit_job.business
                        and t.deleted_at is null) then
    return jsonb_build_object('outcome', 'unknown_job_type');
  end if;
  -- A new job type without a length takes that type's length (the length starts from the type).
  if wanted.job_type_id is distinct from current.job_type_id and not changes ? 'duration_minutes' then
    select t.duration_minutes into wanted.duration_minutes from jobs.job_types t
     where t.business_id = edit_job.business and t.id = wanted.job_type_id;
  end if;
  -- Only a changed time: an old past time left as it is stays.
  if wanted.scheduled_at is distinct from current.scheduled_at
     and wanted.scheduled_at < now() - interval '5 minutes' then
    return jsonb_build_object('outcome', 'scheduled_in_past');
  end if;

  if (wanted.address, wanted.job_type_id, wanted.custom_fields, wanted.scheduled_at, wanted.urgent,
      wanted.quoted_price_cents, wanted.lead_source, wanted.notes, wanted.duration_minutes)
     is not distinct from
     (current.address, current.job_type_id, current.custom_fields, current.scheduled_at,
      current.urgent, current.quoted_price_cents, current.lead_source, current.notes,
      current.duration_minutes) then
    return jsonb_build_object('outcome', 'edited', 'job', jobs.job_answer(current),
                              'tech_notified', false);
  end if;

  -- A taken job's new window (time or length): same overlap rule as assign.
  if current.status in ('accepted', 'on_the_way', 'arrived') and current.tech_id is not null
     and (wanted.scheduled_at is distinct from current.scheduled_at
          or wanted.duration_minutes is distinct from current.duration_minutes) then
    perform dispatch.lock_tech_time(edit_job.business, current.tech_id);
    if not coalesce(edit_job.allow_overlap, false) then
      busy := jobs.tech_busy_job_ids_at(edit_job.business, current.tech_id, edit_job.job,
                                        jobs.job_start(wanted.scheduled_at, current.created_at),
                                        wanted.duration_minutes);
      if cardinality(busy) > 0 then
        return jsonb_build_object('outcome', 'tech_busy', 'busy_job_ids', to_jsonb(busy));
      end if;
    end if;
  end if;

  time_moved := wanted.scheduled_at is distinct from current.scheduled_at;
  update jobs.jobs j
     set address = wanted.address, job_type_id = wanted.job_type_id,
         custom_fields = wanted.custom_fields, scheduled_at = wanted.scheduled_at,
         urgent = wanted.urgent, quoted_price_cents = wanted.quoted_price_cents,
         lead_source = wanted.lead_source, notes = wanted.notes,
         duration_minutes = wanted.duration_minutes
   where j.id = edit_job.job
  returning * into current;
  if time_moved then
    perform dispatch.move_link_ends(edit_job.business, edit_job.job);
  end if;

  if current.status in ('accepted', 'on_the_way', 'arrived') and current.tech_id is not null
     and current.tech_id <> auth.uid() then
    notified := messaging.notify_job_changed(edit_job.business, edit_job.job, current.tech_id);
  end if;
  return jsonb_build_object('outcome', 'edited', 'job', jobs.job_answer(current),
                            'tech_notified', notified);
end
$$;

