-- B652: outside techs, people a business saves with a name and phone and no login (ADR 0024).
-- Spec: agent-os/specs/2026-12-25-2200-job-by-link/b652.md

-- Changing busy tables takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- 1. The key of identity.users: login_id takes the place of id.

alter table identity.users validate constraint users_login_id_fkey;
alter table identity.users validate constraint users_no_login_empty;
alter table identity.users drop constraint users_id_fkey;

-- Turned off, a real account would lose the guard of its login. Turned on, it would need one.
create function identity.keep_has_login() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'has_login of a person never changes' using errcode = 'check_violation';
end
$$;
create trigger keep_has_login before update on identity.users
  for each row when (new.has_login is distinct from old.has_login)
  execute function identity.keep_has_login();

-- 2. The table. The person is a row in identity.users, so jobs and money name them as any tech.

create table identity.outside_techs (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id),
  user_id uuid not null references identity.users (id),
  name text,
  phone text,
  -- What they kept last time, filled in at the next send. Not what a job pays: that is on the job.
  tech_percent smallint,
  asked_to_join_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint outside_techs_user_id_key unique (user_id),
  constraint outside_techs_business_user unique (business_id, user_id),
  constraint outside_techs_name_check check (length(btrim(name)) between 1 and 80),
  constraint outside_techs_phone_check check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  constraint outside_techs_tech_percent_check check (tech_percent between 0 and 100),
  constraint outside_techs_gone_when_removed
    check (num_nonnulls(name, phone) = case when deleted_at is null then 2 else 0 end)
);
create unique index outside_techs_live_phone on identity.outside_techs (business_id, phone)
  where deleted_at is null;

create trigger set_updated_at before update on identity.outside_techs
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on identity.outside_techs
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('identity.outside_techs', 'id', false),
  ('identity.outside_techs', 'business_id', false),
  ('identity.outside_techs', 'user_id', false),
  ('identity.outside_techs', 'name', true),
  ('identity.outside_techs', 'phone', true),
  ('identity.outside_techs', 'tech_percent', false),
  ('identity.outside_techs', 'asked_to_join_at', false),
  ('identity.outside_techs', 'created_at', false),
  ('identity.outside_techs', 'updated_at', false),
  ('identity.outside_techs', 'deleted_at', false);

-- As identity.invites: no policy and no grant to authenticated, read only through the functions.
alter table identity.outside_techs enable row level security;
grant select, insert, update, delete on identity.outside_techs to service_role;

-- 3. Small answers. Granted to no one.

-- False for an outside tech and for an unknown id.
create function identity.has_login(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select u.has_login from identity.users u where u.id = has_login.person), false)
$$;

-- The one answer about an outside tech. The jobs count is added by who needs it.
create function identity.outside_tech_answer(tech identity.outside_techs) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tech_id', tech.user_id, 'name', tech.name, 'phone', tech.phone,
                            'tech_percent', tech.tech_percent,
                            'asked_to_join_at', tech.asked_to_join_at)
$$;

-- 4. List, edit, remove: the API's doors. Each checks the right live.

-- Newest first: ids are time ordered. `before_id` is the last id of the page before.
create function identity.list_outside_techs(business uuid, before_id uuid, page_size integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not (platform.can(list_outside_techs.business, 'team.manage')
          and platform.can(list_outside_techs.business, 'job.assign')) then
    raise exception 'only someone who manages the team and assigns jobs can list outside techs'
      using errcode = 'insufficient_privilege';
  end if;
  return (
    select coalesce(jsonb_agg(identity.outside_tech_answer(t)
                                || jsonb_build_object('jobs', coalesce(c.jobs, 0))
                              order by t.user_id desc), '[]')
      from (select o.* from identity.outside_techs o
             where o.business_id = list_outside_techs.business and o.deleted_at is null
               and (list_outside_techs.before_id is null or o.user_id < list_outside_techs.before_id)
             order by o.user_id desc
             limit list_outside_techs.page_size) t
      left join jobs.tech_job_counts(list_outside_techs.business) c on c.tech_id = t.user_id);
end
$$;

-- Null leaves a field as it is.
create function identity.edit_outside_tech(
  business uuid, person uuid, name text, phone text, percent smallint
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  saved identity.outside_techs;
begin
  if not platform.can(edit_outside_tech.business, 'team.manage') then
    raise exception 'only someone who manages the team can edit an outside tech'
      using errcode = 'insufficient_privilege';
  end if;
  -- The phone before the row, as in outside_tech_to_send.
  perform identity.lock_invite_contacts(edit_outside_tech.business, array[edit_outside_tech.phone]);
  perform 1 from identity.outside_techs o
   where o.business_id = edit_outside_tech.business and o.user_id = edit_outside_tech.person
     and o.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if identity.is_member_contact(edit_outside_tech.business, edit_outside_tech.phone, null) then
    return jsonb_build_object('outcome', 'already_member');
  end if;
  if exists (select 1 from identity.outside_techs o
              where o.business_id = edit_outside_tech.business
                and o.phone = edit_outside_tech.phone and o.deleted_at is null
                and o.user_id <> edit_outside_tech.person) then
    return jsonb_build_object('outcome', 'outside_tech_phone_taken');
  end if;
  update identity.outside_techs o
     set name = coalesce(btrim(edit_outside_tech.name), o.name),
         phone = coalesce(edit_outside_tech.phone, o.phone),
         tech_percent = coalesce(edit_outside_tech.percent, o.tech_percent)
   where o.business_id = edit_outside_tech.business and o.user_id = edit_outside_tech.person
  returning * into saved;
  return jsonb_build_object('outcome', 'saved', 'outside_tech',
    identity.outside_tech_answer(saved) || jsonb_build_object('jobs', coalesce(
      (select c.jobs from jobs.tech_job_counts(edit_outside_tech.business) c
        where c.tech_id = edit_outside_tech.person), 0)));
end
$$;

-- The one erase of an outside tech, live and in a replay after a restore. Checks nothing: the
-- caller holds the row and knows the business. Invites to the same phone stay: they are for the app.
create function identity.erase_outside_tech_data(business uuid, person uuid, at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- The order of erase_member_data: waiting offers close first, then accepted jobs go back.
  perform dispatch.close_open_offers(erase_outside_tech_data.business, erase_outside_tech_data.person);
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

create function identity.remove_outside_tech(business uuid, person uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  tech identity.outside_techs;
begin
  if not platform.can(remove_outside_tech.business, 'team.erase') then
    raise exception 'only someone who erases team members can remove an outside tech'
      using errcode = 'insufficient_privilege';
  end if;
  select * into tech from identity.outside_techs o
   where o.business_id = remove_outside_tech.business and o.user_id = remove_outside_tech.person
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- A retry writes nothing.
  if tech.deleted_at is not null then
    return jsonb_build_object('outcome', 'removed');
  end if;
  -- Jobs before the balance, each in its own statement: a close that commits in between is seen as
  -- an open job or as money, never as neither.
  if exists (select 1 from jobs.jobs j
              where j.business_id = remove_outside_tech.business
                and j.tech_id = remove_outside_tech.person
                and j.status in ('accepted', 'on_the_way', 'arrived') and j.deleted_at is null) then
    return jsonb_build_object('outcome', 'has_open_job');
  end if;
  if exists (select 1 from ledger.tech_balances(remove_outside_tech.business) b
              where b.tech_id = remove_outside_tech.person and b.cents <> 0) then
    return jsonb_build_object('outcome', 'open_balance');
  end if;
  perform identity.erase_outside_tech_data(remove_outside_tech.business, remove_outside_tech.person,
                                           now());
  -- Ids only (ADR 0011); the changes wrote their own trigger rows.
  perform audit.record(remove_outside_tech.business, auth.uid(), 'team.erase',
                       'identity.erased_members', remove_outside_tech.person, null, null, null);
  return jsonb_build_object('outcome', 'removed');
end
$$;

-- 5. The door for sending a job by link (B653). Granted to no one and checks no right: the caller
-- did. A saved person by id, or the one with this phone, else a new one. The row stays locked until
-- the send commits.
create function identity.outside_tech_to_send(
  business uuid, person uuid, name text, phone text, percent smallint
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  tech identity.outside_techs;
  new_person uuid;
begin
  if num_nonnulls(outside_tech_to_send.name, outside_tech_to_send.phone)
       <> (case when outside_tech_to_send.person is null then 2 else 0 end) then
    raise exception 'send a saved person, or a name and a phone'
      using errcode = 'invalid_parameter_value';
  end if;

  if outside_tech_to_send.person is not null then
    select * into tech from identity.outside_techs o
     where o.business_id = outside_tech_to_send.business and o.user_id = outside_tech_to_send.person
       and o.deleted_at is null
       for update;
    if not found then
      return jsonb_build_object('outcome', 'not_found');
    end if;
  else
    -- Two sends to the same new phone at once: the second waits and finds the first's person.
    perform identity.lock_invite_contacts(outside_tech_to_send.business,
                                          array[outside_tech_to_send.phone]);
    select * into tech from identity.outside_techs o
     where o.business_id = outside_tech_to_send.business and o.phone = outside_tech_to_send.phone
       and o.deleted_at is null
       for update;
  end if;

  if identity.is_member_contact(outside_tech_to_send.business,
                                coalesce(tech.phone, outside_tech_to_send.phone), null) then
    return jsonb_build_object('outcome', 'already_member');
  end if;

  if tech.id is null then
    new_person := platform.uuid_v7();
    insert into identity.users (id, has_login) values (new_person, false);
    insert into identity.outside_techs (business_id, user_id, name, phone, tech_percent)
      values (outside_tech_to_send.business, new_person, btrim(outside_tech_to_send.name),
              outside_tech_to_send.phone, outside_tech_to_send.percent)
      returning * into tech;
  elsif outside_tech_to_send.percent is not null then
    update identity.outside_techs o set tech_percent = outside_tech_to_send.percent
     where o.id = tech.id;
  end if;
  return jsonb_build_object('outcome', 'ok', 'tech_id', tech.user_id, 'name', tech.name,
                            'phone', tech.phone);
end
$$;

revoke all on function identity.keep_has_login(), identity.has_login(uuid),
  identity.outside_tech_answer(identity.outside_techs),
  identity.list_outside_techs(uuid, uuid, integer),
  identity.edit_outside_tech(uuid, uuid, text, text, smallint),
  identity.erase_outside_tech_data(uuid, uuid, timestamptz),
  identity.remove_outside_tech(uuid, uuid),
  identity.outside_tech_to_send(uuid, uuid, text, text, smallint)
  from public, anon, authenticated, service_role;
grant execute on function identity.list_outside_techs(uuid, uuid, integer) to jovi_api;
grant execute on function identity.edit_outside_tech(uuid, uuid, text, text, smallint) to jovi_api;
grant execute on function identity.remove_outside_tech(uuid, uuid) to jovi_api;

-- 6. Who reads people. Each keeps its answer for members.

-- As 20261220173100. The second read runs only when the first found nothing.
create or replace function identity.member_name(business uuid, person uuid) returns text
language sql stable set search_path = '' as $$
  select coalesce(
    (select u.name from identity.users u
      where u.id = member_name.person and u.deleted_at is null
        and exists (
          select 1 from identity.memberships m
           where m.business_id = member_name.business and m.user_id = member_name.person
             and m.created_at > coalesce(
               (select max(x.erased_at) from identity.erased_members x
                 where x.business_id = member_name.business and x.user_id = member_name.person),
               '-infinity'))),
    (select o.name from identity.outside_techs o
      where o.business_id = member_name.business and o.user_id = member_name.person
        and o.deleted_at is null))
$$;

create or replace function identity.member_phone(business uuid, person uuid) returns text
language sql stable set search_path = '' as $$
  select coalesce(
    (select u.phone from identity.users u
      where u.id = member_phone.person and u.deleted_at is null
        and exists (
          select 1 from identity.memberships m
           where m.business_id = member_phone.business and m.user_id = member_phone.person
             and m.created_at > coalesce(
               (select max(x.erased_at) from identity.erased_members x
                 where x.business_id = member_phone.business and x.user_id = member_phone.person),
               '-infinity'))),
    (select o.phone from identity.outside_techs o
      where o.business_id = member_phone.business and o.user_id = member_phone.person
        and o.deleted_at is null))
$$;

-- True for a member or an outside tech, now or before: who left keeps their months in Insights.
create or replace function identity.was_member(business uuid, person uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from identity.memberships m
                  where m.business_id = was_member.business and m.user_id = was_member.person)
      or exists (select 1 from identity.outside_techs o
                  where o.business_id = was_member.business and o.user_id = was_member.person)
$$;

-- As 20261226150000. An outside tech has no membership: their last share stands in its place.
create or replace function identity.split_percents(business uuid, tech uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'tech_percent', coalesce(m.tech_percent, o.tech_percent),
           'business_percent', b.default_tech_percent,
           'tech_owns', coalesce(r.key = 'owner', false))
    from identity.businesses b
    left join identity.memberships m
      on m.business_id = b.id and m.user_id = split_percents.tech and m.deleted_at is null
    left join identity.roles r on r.id = m.role_id
    left join identity.outside_techs o
      on o.business_id = b.id and o.user_id = split_percents.tech
   where b.id = split_percents.business
$$;

-- As 20261218233000. A person with no login has nowhere to read a notice, so none is written.
create or replace function messaging.record(business uuid, recipient uuid, category text, job uuid)
returns messaging.notifications
language plpgsql security definer set search_path = '' as $$
declare
  saved messaging.notifications;
begin
  insert into messaging.notifications (business_id, user_id, category, job_id)
    select record.business, record.recipient, record.category, record.job
     where identity.has_login(record.recipient)
       and (record.category in ('job_offer', 'new_device_login')
            or coalesce((select s.enabled from messaging.settings s
                          where s.business_id = record.business and s.user_id = record.recipient
                            and s.category = messaging.switch_of(record.category)), true))
    on conflict do nothing
    returning * into saved;
  return saved;
end
$$;

-- As 20261223200000, and the row of an outside tech: the monthly backup lists everyone as deleted.
create or replace function identity.erase_account_data(
  person uuid, at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  phones text[];
  emails text[];
  changed boolean := false;
  step integer;
begin
  -- Read before the user row loses its phone and the login row goes.
  select coalesce(array_agg(distinct p.phone), '{}') into phones
    from (select u.phone from identity.users u where u.id = erase_account_data.person
          union all
          select i.phone from identity.invites i where i.used_by = erase_account_data.person) p
   where p.phone is not null;
  select coalesce(array_agg(distinct e.email), '{}') into emails
    from (select l.email from identity.user_logins l where l.user_id = erase_account_data.person
          union all
          select i.email from identity.invites i where i.used_by = erase_account_data.person) e
   where e.email is not null;

  update identity.users u
     set deleted_at = coalesce(u.deleted_at, erase_account_data.at), name = null, phone = null,
         username = null
   where u.id = erase_account_data.person
     and (u.deleted_at is null or u.name is not null or u.phone is not null
          or u.username is not null);
  changed := found;
  -- B652: the name and phone of an outside tech are here, not on the user row.
  update identity.outside_techs o
     set name = null, phone = null, deleted_at = erase_account_data.at
   where o.user_id = erase_account_data.person and o.deleted_at is null;
  changed := changed or found;
  changed := identity.erase_invites_to(erase_account_data.person, phones, emails,
                                       erase_account_data.at) or changed;
  delete from identity.user_logins l where l.user_id = erase_account_data.person;
  changed := changed or found;
  delete from identity.email_codes c where c.user_id = erase_account_data.person;
  changed := changed or found;
  update auth.users a set phone = null, phone_confirmed_at = null
   where a.id = erase_account_data.person
     and (a.phone is not null or a.phone_confirmed_at is not null);
  changed := changed or found;
  delete from auth.identities i where i.user_id = erase_account_data.person and i.provider = 'phone';
  changed := changed or found;
  delete from auth.sessions s where s.user_id = erase_account_data.person;
  changed := changed or found;
  delete from auth.refresh_tokens t where t.user_id = erase_account_data.person::text;
  changed := changed or found;
  delete from jobs.saved_filters f where f.user_id = erase_account_data.person;
  changed := changed or found;
  delete from messaging.settings s where s.user_id = erase_account_data.person;
  changed := changed or found;
  -- The B73 trigger does this when deleted_at is first set; a copy may hold tokens of a row
  -- already deleted.
  delete from messaging.push_tokens p where p.user_id = erase_account_data.person;
  get diagnostics step = row_count;
  return changed or step > 0;
end
$$;

-- As 20261226010000, and an outside tech first.
create or replace function identity.re_erase_member(
  business uuid, person uuid, at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  here boolean;
  login_left boolean;
  outsider identity.outside_techs;
begin
  -- B652: an outside tech has no login and no membership, only their own row to clean.
  select * into outsider from identity.outside_techs o
   where o.business_id = re_erase_member.business and o.user_id = re_erase_member.person
     for update;
  if found then
    if outsider.deleted_at is not null
       and exists (select 1 from identity.users u
                    where u.id = re_erase_member.person and u.deleted_at is not null)
       and not exists (select 1 from dispatch.job_offers f
                        where f.business_id = re_erase_member.business
                          and f.tech_id = re_erase_member.person and f.answer is null)
       and not exists (select 1 from jobs.jobs j
                        where j.business_id = re_erase_member.business
                          and j.tech_id = re_erase_member.person and j.status = 'accepted'
                          and j.deleted_at is null) then
      return false;
    end if;
    perform identity.erase_outside_tech_data(re_erase_member.business, re_erase_member.person,
                                             re_erase_member.at);
    return true;
  end if;

  -- The B232 lock order: all of the person's memberships, by id.
  perform 1 from identity.memberships m where m.user_id = re_erase_member.person
    order by m.id for update;

  login_left := identity.wipes_login(re_erase_member.business, re_erase_member.person,
                                     re_erase_member.at, re_erase_member.at)
    and (
      exists (select 1 from identity.users u
               where u.id = re_erase_member.person
                 and (u.deleted_at is null or u.name is not null or u.phone is not null
                      or u.username is not null))
      or exists (select 1 from identity.user_logins l where l.user_id = re_erase_member.person)
      or exists (select 1 from auth.users a
                  where a.id = re_erase_member.person
                    and (a.phone is not null or a.phone_confirmed_at is not null))
      or exists (select 1 from auth.identities i
                  where i.user_id = re_erase_member.person and i.provider = 'phone'));

  here := exists (select 1 from identity.users u where u.id = re_erase_member.person)
    and exists (select 1 from identity.businesses b where b.id = re_erase_member.business)
    and not exists (select 1 from identity.memberships m
                     where m.business_id = re_erase_member.business
                       and m.user_id = re_erase_member.person
                       and m.created_at > re_erase_member.at);
  if not here then
    -- Nothing to erase in the business: only a login the list says is gone.
    if not login_left or not exists (
      select 1 from identity.erased_members l
       where l.business_id = re_erase_member.business and l.user_id = re_erase_member.person
         and l.erased_at = re_erase_member.at and l.login_wiped) then
      return false;
    end if;
    perform identity.erase_login(re_erase_member.person, re_erase_member.at);
    perform identity.end_sessions_if_no_business(re_erase_member.person);
    return true;
  end if;

  if not (
    exists (select 1 from identity.memberships m
             where m.business_id = re_erase_member.business and m.user_id = re_erase_member.person
               and m.deleted_at is null)
    or exists (select 1 from jobs.job_events e
                where e.business_id = re_erase_member.business and e.user_id = re_erase_member.person
                  and e.lat is not null)
    or exists (select 1 from ledger.fix_requests f
                where f.business_id = re_erase_member.business and f.tech_id = re_erase_member.person
                  and f.note is not null)
    or exists (select 1 from jobs.picked_places p
                where p.business_id = re_erase_member.business and p.user_id = re_erase_member.person)
    or exists (select 1 from identity.member_notes n
                where n.business_id = re_erase_member.business and n.user_id = re_erase_member.person)
    or exists (select 1 from identity.time_off t
                where t.business_id = re_erase_member.business and t.user_id = re_erase_member.person)
    or exists (select 1 from messaging.quiet_hours q
                where q.business_id = re_erase_member.business and q.user_id = re_erase_member.person)
    or exists (select 1 from support.feedback f
                where f.business_id = re_erase_member.business and f.user_id = re_erase_member.person
                  and (f.text <> 'Removed' or f.device <> 'Removed'))
    or exists (select 1 from identity.invites i
                 join identity.users u on u.id = re_erase_member.person
                 left join identity.user_logins l on l.user_id = u.id
                where i.business_id = re_erase_member.business
                  and (i.phone = u.phone or i.email = l.email)
                  and i.created_at <= re_erase_member.at
                  and i.deleted_at is null and i.used_at is null)
    or login_left) then
    return false;
  end if;

  perform identity.erase_member_data(re_erase_member.business, re_erase_member.person,
                                     re_erase_member.at, re_erase_member.at);
  return true;
end
$$;
