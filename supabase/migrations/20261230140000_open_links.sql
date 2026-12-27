-- B663 part a: a link for anyone. People ask for the job on its page, the owner reads who asked.
-- Spec: agent-os/specs/2026-12-25-2200-job-by-link/b663.md
-- Lock order: job, offer, link (personal, then open), asks. A stranger's press locks only the open
-- link: every end of a link writes that row, so what is read under its lock is final.

-- The foreign keys and the trigger lock busy tables for a moment: give up rather than queue.
set local lock_timeout = '5s';

-- 1. The tables.

create table dispatch.open_links (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id),
  job_id uuid not null,
  -- What whoever gets the job keeps.
  tech_percent smallint not null,
  -- SHA-256 of the token in the link. The token itself is never saved.
  token_hash bytea not null,
  made_by uuid not null references identity.users (id),
  ends_at timestamptz not null,
  -- The first end. The 7 days of the names count from it, also when the reason changes later.
  ended_at timestamptz,
  end_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint open_links_business_id_key unique (business_id, id),
  constraint open_links_job_fkey foreign key (business_id, job_id) references jobs.jobs (business_id, id),
  constraint open_links_token_hash_key unique (token_hash),
  constraint open_links_token_hash_check check (length(token_hash) = 32),
  constraint open_links_tech_percent_check check (tech_percent between 0 and 100),
  constraint open_links_end_reason_check
    check (end_reason in ('stopped', 'ran_out', 'someone_else', 'canceled')),
  constraint open_links_ended_with_reason check ((ended_at is null) = (end_reason is null))
);
create unique index open_links_one_working on dispatch.open_links (business_id, job_id)
  where ended_at is null;
create index open_links_business_job on dispatch.open_links (business_id, job_id);
create index open_links_made_by on dispatch.open_links (made_by);
-- For the timer.
create index open_links_waiting_end on dispatch.open_links (ends_at) where ended_at is null;

create table dispatch.link_asks (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null,
  open_link_id uuid not null,
  -- As a stranger typed them: nobody checked that they are theirs.
  name text not null,
  phone text not null,
  -- The browser that asked.
  cookie_hash bytea not null,
  withdrawn_at timestamptz,
  -- The owner took them off the list. Never told to them.
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint link_asks_link_fkey foreign key (business_id, open_link_id)
    references dispatch.open_links (business_id, id),
  -- One ask per browser. Starts with the key above, so it serves that too.
  constraint link_asks_one_per_browser unique (business_id, open_link_id, cookie_hash),
  constraint link_asks_name_check check (length(name) <= 60 and length(btrim(name)) >= 1),
  constraint link_asks_phone_check check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  constraint link_asks_cookie_hash_check check (length(cookie_hash) = 32)
);
create index link_asks_business_phone on dispatch.link_asks (business_id, phone);

create trigger set_updated_at before update on dispatch.open_links
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on dispatch.open_links
  for each row execute function audit.capture_change();
create trigger set_updated_at before update on dispatch.link_asks
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on dispatch.link_asks
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('dispatch.open_links', 'id', false),
  ('dispatch.open_links', 'business_id', false),
  ('dispatch.open_links', 'job_id', false),
  ('dispatch.open_links', 'tech_percent', false),
  ('dispatch.open_links', 'token_hash', true),
  ('dispatch.open_links', 'made_by', false),
  ('dispatch.open_links', 'ends_at', false),
  ('dispatch.open_links', 'ended_at', false),
  ('dispatch.open_links', 'end_reason', false),
  ('dispatch.open_links', 'created_at', false),
  ('dispatch.open_links', 'updated_at', false),
  ('dispatch.link_asks', 'id', false),
  ('dispatch.link_asks', 'business_id', false),
  ('dispatch.link_asks', 'open_link_id', false),
  ('dispatch.link_asks', 'name', true),
  ('dispatch.link_asks', 'phone', true),
  ('dispatch.link_asks', 'cookie_hash', true),
  ('dispatch.link_asks', 'withdrawn_at', false),
  ('dispatch.link_asks', 'removed_at', false),
  ('dispatch.link_asks', 'created_at', false),
  ('dispatch.link_asks', 'updated_at', false);

-- As dispatch.job_links: no policy and no grant to authenticated, read only through the functions.
alter table dispatch.open_links enable row level security;
alter table dispatch.link_asks enable row level security;
grant select, insert, update, delete on dispatch.open_links, dispatch.link_asks to service_role;

-- 2. Small parts. Granted to no one.

-- Whose number each phone is: an active member, else an outside tech, else new. For the owner's list
-- only: a page that asked this would tell a stranger whom the business knows.
create function identity.known_phones(business uuid, phones text[])
returns table (phone text, who text, name text, tech_id uuid)
language sql stable set search_path = '' as $$
  select asked.phone,
         case when m.found then 'member' when o.user_id is not null then 'saved' else 'new' end,
         case when m.found then m.name else o.name end,
         case when m.found then null else o.user_id end
    from (select distinct p from unnest(known_phones.phones) p) asked(phone)
    left join lateral (
      select true as found, u.name
        from identity.memberships s
        join identity.users u on u.id = s.user_id and u.deleted_at is null
       where s.business_id = known_phones.business and s.active and s.deleted_at is null
         and u.phone = asked.phone
       order by s.created_at, s.id
       limit 1) m on true
    left join identity.outside_techs o
      on o.business_id = known_phones.business and o.phone = asked.phone and o.deleted_at is null
$$;

-- The one answer about an open link to the business. It is over once its time passed, whatever the
-- timer did.
create function dispatch.open_link_answer(link dispatch.open_links) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', link.id, 'tech_percent', link.tech_percent,
    'state', case when link.ended_at is not null then link.end_reason
                  when link.ends_at <= now() then 'ran_out'
                  else 'open' end,
    'made_at', link.created_at, 'ends_at', link.ends_at,
    'ended_at', coalesce(link.ended_at, case when link.ends_at <= now() then link.ends_at end))
$$;

-- The one place that decides what an open link shows, with the keys of dispatch.link_view. Only `open`
-- and `asked` get facts. The name is the one this browser typed.
create function dispatch.open_link_view(link dispatch.open_links, cookie_hash bytea) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  business jsonb := identity.business_for_receipt(link.business_id);
  facts jsonb := dispatch.link_facts(link.business_id, link.job_id);
  own dispatch.link_asks;
  state text;
begin
  select * into own from dispatch.link_asks k
   where k.business_id = link.business_id and k.open_link_id = link.id
     and k.cookie_hash = open_link_view.cookie_hash;
  state := case
    when link.id is null then 'not_found'
    when business is null or facts is null then 'ended'
    -- Stopped only closes the list to new people.
    when link.end_reason <> 'stopped' then link.end_reason
    when link.ends_at <= now() then 'ran_out'
    when own.withdrawn_at is not null then 'withdrawn'
    -- Also when the owner removed them.
    when own.id is not null then 'asked'
    when link.ended_at is not null then 'stopped'
    -- Withdrawn, removed and repeated ones count: else the count would tell about others.
    when (select count(*) from dispatch.link_asks k
           where k.business_id = link.business_id and k.open_link_id = link.id) >= 20 then 'full'
    else 'open' end;
  if state in ('not_found', 'ended') then
    business := null;
  end if;
  return jsonb_build_object(
    'state', state,
    'business_id', case when business is not null then link.business_id end,
    'business', business,
    'logo_id', case when business is not null then files.current_logo(link.business_id) end,
    'facts', case when state in ('open', 'asked') then
               facts || jsonb_build_object('tech_percent', link.tech_percent, 'name', own.name) end,
    'job', null, 'money', null, 'in_business', null, 'was_taken', false, 'tries_left', null);
end
$$;

-- 3. When it ends.

-- Somebody has the job, or it is over. Stopped links too: who asked there now reads that the job is
-- gone. One past its end ran out first, and stays so. The caller holds the job.
create function dispatch.end_open_links(business uuid, job uuid, reason text) returns void
language sql set search_path = '' as $$
  update dispatch.open_links l
     set ended_at = coalesce(l.ended_at, least(now(), l.ends_at)),
         end_reason = case when l.ended_at is null and l.ends_at <= now() then 'ran_out'
                           else end_open_links.reason end
   where l.business_id = end_open_links.business and l.job_id = end_open_links.job
     and (l.ended_at is null or l.end_reason = 'stopped')
$$;

-- Every way to get, close or cancel a job writes this event in its own transaction.
create function jobs.end_open_links() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform dispatch.end_open_links(new.business_id, new.job_id,
    case new.to_status when 'canceled' then 'canceled' else 'someone_else' end);
  return null;
end
$$;
create trigger end_open_links after insert on jobs.job_events
  for each row when (new.to_status not in ('new', 'offered'))
  execute function jobs.end_open_links();

-- As 20261227000100, open links too.
create or replace function dispatch.move_link_ends(business uuid, job uuid) returns void
language sql set search_path = '' as $$
  update dispatch.job_links l
     set ends_at = dispatch.link_ends_at(move_link_ends.business, move_link_ends.job)
   where l.business_id = move_link_ends.business and l.job_id = move_link_ends.job
     and l.ended_at is null and l.ends_at > now();
  update dispatch.open_links l
     set ends_at = dispatch.link_ends_at(move_link_ends.business, move_link_ends.job)
   where l.business_id = move_link_ends.business and l.job_id = move_link_ends.job
     and l.ended_at is null and l.ends_at > now()
$$;

-- As 20261227000100, and what they typed on open links goes, found by their phone. So the caller runs
-- this before the phone goes.
create or replace function dispatch.end_links_of(business uuid, person uuid) returns void
language plpgsql set search_path = '' as $$
declare
  one_job uuid;
  gone uuid[];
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
  -- The caller does this next. Here first, as it locks jobs, and the asks are locked last.
  perform dispatch.unassign_not_started(end_links_of.business, end_links_of.person);
  -- In the order of dispatch.remove_ask, so the two never wait on each other.
  select array_agg(a.id) into gone
    from (select k.id from dispatch.link_asks k
           where k.business_id = end_links_of.business
             and k.phone = identity.member_phone(end_links_of.business, end_links_of.person)
           order by k.id
             for update) a;
  delete from dispatch.link_asks k where k.id = any (gone);
end
$$;

-- The timer. It never waits: a row somebody holds is for the next run.
create function dispatch.tidy_open_links(max_rows integer) returns void
language plpgsql set search_path = '' as $$
begin
  update dispatch.open_links l set ended_at = l.ends_at, end_reason = 'ran_out'
   where l.id in (select due.id from dispatch.open_links due
                   where due.ended_at is null and due.ends_at <= now()
                   order by due.ends_at limit tidy_open_links.max_rows
                     for update skip locked);
  -- Starts from the asks: few, as none lives long. Ended links stay for good. Hours: a day can have 23.
  delete from dispatch.link_asks k
   where k.id in (select old.id from dispatch.link_asks old
                    join dispatch.open_links l
                      on l.business_id = old.business_id and l.id = old.open_link_id
                   where l.ended_at <= now() - interval '168 hours'
                   limit tidy_open_links.max_rows
                     for update of old skip locked);
end
$$;
select cron.schedule('tidy-open-links', '*/10 * * * *', 'select dispatch.tidy_open_links(1000)');

-- 4. The API's doors for the owner. Each checks the rights live.

create function dispatch.check_open_link_rights(business uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if not (platform.can(check_open_link_rights.business, 'team.manage')
          and platform.can(check_open_link_rights.business, 'job.assign')) then
    raise exception 'only someone who manages the team and assigns jobs can use a link for anyone'
      using errcode = 'insufficient_privilege';
  end if;
end
$$;

create function dispatch.make_open_link(business uuid, job uuid, percent smallint, token_hash bytea)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  made dispatch.open_links;
begin
  perform dispatch.check_open_link_rights(make_open_link.business);
  perform jobs.refuse_copy(make_open_link.business, make_open_link.job);
  current := jobs.dispatch_view(make_open_link.business, make_open_link.job); -- locks the job
  if current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current ->> 'status' not in ('new', 'offered') then
    return jsonb_build_object('outcome', 'job_not_open');
  end if;
  -- One the timer didn't reach yet.
  update dispatch.open_links l set ended_at = l.ends_at, end_reason = 'ran_out'
   where l.business_id = make_open_link.business and l.job_id = make_open_link.job
     and l.ended_at is null and l.ends_at <= now();
  if exists (select 1 from dispatch.open_links l
              where l.business_id = make_open_link.business and l.job_id = make_open_link.job
                and l.ended_at is null) then
    return jsonb_build_object('outcome', 'open_link_exists');
  end if;
  insert into dispatch.open_links (business_id, job_id, tech_percent, token_hash, made_by, ends_at)
    values (make_open_link.business, make_open_link.job, make_open_link.percent,
            make_open_link.token_hash, auth.uid(),
            dispatch.link_ends_at(make_open_link.business, make_open_link.job))
    returning * into made;
  return jsonb_build_object('outcome', 'made', 'link', dispatch.open_link_answer(made),
                            'facts', dispatch.link_facts(made.business_id, made.job_id));
end
$$;

-- The repeat of a key: the first answer may be lost, and its link can't be read again. The same row
-- gets a new token, only while nobody used the first one.
create function dispatch.make_open_link_again(business uuid, job uuid, link uuid, token_hash bytea)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  made dispatch.open_links;
begin
  perform dispatch.check_open_link_rights(make_open_link_again.business);
  if jobs.dispatch_view(make_open_link_again.business, make_open_link_again.job) is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select * into made from dispatch.open_links l
   where l.business_id = make_open_link_again.business and l.job_id = make_open_link_again.job
     and l.id = make_open_link_again.link
     for update;
  -- Asks are read after the lock, in a statement of their own: an ask holds the link until it is saved.
  if made.id is null or made.ended_at is not null or made.ends_at <= now()
     or exists (select 1 from dispatch.link_asks k
                 where k.business_id = made.business_id and k.open_link_id = made.id) then
    return jsonb_build_object('outcome', 'link_ended');
  end if;
  update dispatch.open_links l set token_hash = make_open_link_again.token_hash
   where l.id = made.id
  returning * into made;
  return jsonb_build_object('outcome', 'made', 'link', dispatch.open_link_answer(made),
                            'facts', dispatch.link_facts(made.business_id, made.job_id));
end
$$;

-- The newest one. No percent in the answer: who only assigns jobs may not read it.
create function dispatch.stop_open_link(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  link dispatch.open_links;
begin
  if not platform.can(stop_open_link.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can stop a link'
      using errcode = 'insufficient_privilege';
  end if;
  if jobs.dispatch_view(stop_open_link.business, stop_open_link.job) is null then -- locks the job
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select * into link from dispatch.open_links l
   where l.business_id = stop_open_link.business and l.job_id = stop_open_link.job
   order by l.id desc limit 1
     for update;
  if link.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if link.ended_at is null and link.ends_at > now() then
    update dispatch.open_links l set ended_at = now(), end_reason = 'stopped' where l.id = link.id
    returning * into link;
  end if;
  return jsonb_build_object('outcome', 'stopped',
                            'link', dispatch.open_link_answer(link) - 'tech_percent');
end
$$;

-- Each number once, by its first ask that still stands, on every open link of the job. A number that was
-- removed once stays away.
create function dispatch.job_asks(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  newest dispatch.open_links;
  asks jsonb;
begin
  perform dispatch.check_open_link_rights(job_asks.business);
  if dispatch.link_facts(job_asks.business, job_asks.job) is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select * into newest from dispatch.open_links l
   where l.business_id = job_asks.business and l.job_id = job_asks.job
   order by l.id desc limit 1;

  with every_ask as (
    select k.* from dispatch.link_asks k
      join dispatch.open_links l on l.business_id = k.business_id and l.id = k.open_link_id
     where l.business_id = job_asks.business and l.job_id = job_asks.job
  ), firsts as (
    select distinct on (k.phone) k.id, k.name, k.phone, k.created_at from every_ask k
     where k.withdrawn_at is null
       and not exists (select 1 from every_ask r where r.phone = k.phone and r.removed_at is not null)
     order by k.phone, k.id
  ), listed as (
    select f.* from firsts f order by f.id desc limit 100
  )
  select jsonb_agg(jsonb_build_object(
           'id', f.id, 'name', f.name, 'phone', f.phone, 'asked_at', f.created_at,
           'who', p.who, 'saved_name', p.name, 'jobs', coalesce(c.jobs, 0)) order by f.id desc)
    into asks
    from listed f
    join identity.known_phones(job_asks.business, array(select phone from listed)) p on p.phone = f.phone
    left join jobs.tech_job_counts(job_asks.business) c on c.tech_id = p.tech_id;
  return jsonb_build_object('outcome', 'found',
    'link', case when newest.id is not null then dispatch.open_link_answer(newest) end,
    'asks', coalesce(asks, '[]'));
end
$$;

create function dispatch.remove_ask(business uuid, job uuid, ask uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  gone text;
begin
  perform dispatch.check_open_link_rights(remove_ask.business);
  select k.phone into gone from dispatch.link_asks k
    join dispatch.open_links l on l.business_id = k.business_id and l.id = k.open_link_id
   where l.business_id = remove_ask.business and l.job_id = remove_ask.job and k.id = remove_ask.ask;
  if gone is null or dispatch.link_facts(remove_ask.business, remove_ask.job) is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- In the order of dispatch.end_links_of.
  perform 1 from dispatch.link_asks k
    join dispatch.open_links l on l.business_id = k.business_id and l.id = k.open_link_id
   where l.business_id = remove_ask.business and l.job_id = remove_ask.job and k.phone = gone
   order by k.id
     for update of k;
  update dispatch.link_asks k set removed_at = now()
    from dispatch.open_links l
   where l.business_id = remove_ask.business and l.job_id = remove_ask.job
     and k.business_id = l.business_id and k.open_link_id = l.id
     and k.phone = gone and k.removed_at is null;
  return jsonb_build_object('outcome', 'removed');
end
$$;

-- 5. The page's doors.

-- As 20261227120000: a hash of no personal link may be of an open one.
create or replace function dispatch.job_link_page(token_hash bytea, cookie_hash bytea) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  link dispatch.job_links;
  open_link dispatch.open_links;
begin
  perform dispatch.check_page_call(
    array_remove(array[job_link_page.token_hash, job_link_page.cookie_hash], null));
  select * into link from dispatch.job_links l where l.token_hash = job_link_page.token_hash;
  if link.id is not null then
    return dispatch.link_view(link, job_link_page.cookie_hash);
  end if;
  select * into open_link from dispatch.open_links l where l.token_hash = job_link_page.token_hash;
  return dispatch.open_link_view(open_link, job_link_page.cookie_hash);
end
$$;

-- Never looks the number up, not even in the other asks: neither the answer nor its time may tell a
-- stranger whom the business knows or who else asked. Only the owner's list compares.
create function dispatch.ask_for_job(token_hash bytea, cookie_hash bytea, name text, phone text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  link dispatch.open_links;
  view jsonb;
begin
  perform dispatch.check_page_call(array[ask_for_job.token_hash, ask_for_job.cookie_hash]);
  select * into link from dispatch.open_links l where l.token_hash = ask_for_job.token_hash for update;
  view := dispatch.open_link_view(link, ask_for_job.cookie_hash);
  if view ->> 'state' <> 'open' then
    return view;
  end if;
  insert into dispatch.link_asks (business_id, open_link_id, name, phone, cookie_hash)
    values (link.business_id, link.id, ask_for_job.name, ask_for_job.phone, ask_for_job.cookie_hash);
  return dispatch.open_link_view(link, ask_for_job.cookie_hash);
end
$$;

create function dispatch.withdraw_ask(token_hash bytea, cookie_hash bytea) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  link dispatch.open_links;
  view jsonb;
begin
  perform dispatch.check_page_call(array[withdraw_ask.token_hash, withdraw_ask.cookie_hash]);
  select * into link from dispatch.open_links l where l.token_hash = withdraw_ask.token_hash for update;
  view := dispatch.open_link_view(link, withdraw_ask.cookie_hash);
  if view ->> 'state' <> 'asked' then
    return view;
  end if;
  update dispatch.link_asks k set withdrawn_at = now()
   where k.business_id = link.business_id and k.open_link_id = link.id
     and k.cookie_hash = withdraw_ask.cookie_hash;
  return dispatch.open_link_view(link, withdraw_ask.cookie_hash);
end
$$;

revoke all on function identity.known_phones(uuid, text[]),
  dispatch.open_link_answer(dispatch.open_links), dispatch.open_link_view(dispatch.open_links, bytea),
  dispatch.end_open_links(uuid, uuid, text), jobs.end_open_links(),
  dispatch.tidy_open_links(integer), dispatch.check_open_link_rights(uuid),
  dispatch.make_open_link(uuid, uuid, smallint, bytea),
  dispatch.make_open_link_again(uuid, uuid, uuid, bytea),
  dispatch.stop_open_link(uuid, uuid), dispatch.job_asks(uuid, uuid),
  dispatch.remove_ask(uuid, uuid, uuid), dispatch.ask_for_job(bytea, bytea, text, text),
  dispatch.withdraw_ask(bytea, bytea)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function dispatch.make_open_link(uuid, uuid, smallint, bytea) to jovi_api;
grant execute on function dispatch.make_open_link_again(uuid, uuid, uuid, bytea) to jovi_api;
grant execute on function dispatch.stop_open_link(uuid, uuid) to jovi_api;
grant execute on function dispatch.job_asks(uuid, uuid) to jovi_api;
grant execute on function dispatch.remove_ask(uuid, uuid, uuid) to jovi_api;
grant execute on function dispatch.ask_for_job(bytea, bytea, text, text) to jovi_api;
grant execute on function dispatch.withdraw_ask(bytea, bytea) to jovi_api;
