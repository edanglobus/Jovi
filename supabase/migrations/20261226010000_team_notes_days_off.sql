-- B624: private notes and days off of a person in a business.
-- Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off

-- Not a column of memberships: a member reads their own membership row, and these are about them.
create table identity.member_notes (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id),
  user_id uuid not null references identity.users (id),
  notes text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint member_notes_one unique (business_id, user_id),
  constraint member_notes_length check (char_length(notes) between 1 and 2000)
);

create table identity.time_off (
  id uuid primary key,
  business_id uuid not null references identity.businesses (id),
  user_id uuid not null references identity.users (id),
  first_day date not null,
  last_day date not null,
  created_by uuid not null references identity.users (id),
  created_at timestamptz not null default now(),
  constraint time_off_days check (last_day >= first_day and last_day - first_day < 366)
);
create index time_off_business_last_day on identity.time_off (business_id, last_day);
-- Every foreign key has an index of its own.
create index member_notes_user_id on identity.member_notes (user_id);
create index time_off_user_id on identity.time_off (user_id);
create index time_off_created_by on identity.time_off (created_by);

create trigger audit after insert or update or delete on identity.member_notes
  for each row execute function audit.capture_change();
create trigger audit after insert or update or delete on identity.time_off
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('identity.member_notes', 'id', false),
  ('identity.member_notes', 'business_id', false),
  ('identity.member_notes', 'user_id', false),
  ('identity.member_notes', 'notes', true),
  ('identity.member_notes', 'created_at', false),
  ('identity.member_notes', 'updated_at', false),
  ('identity.time_off', 'id', false),
  ('identity.time_off', 'business_id', false),
  ('identity.time_off', 'user_id', false),
  -- When a person is away from home.
  ('identity.time_off', 'first_day', true),
  ('identity.time_off', 'last_day', true),
  ('identity.time_off', 'created_by', false),
  ('identity.time_off', 'created_at', false);

alter table identity.member_notes enable row level security;
alter table identity.time_off enable row level security;
grant select on identity.member_notes, identity.time_off to authenticated;
grant select, insert, update, delete on identity.member_notes, identity.time_off to service_role;
create policy member_notes_read on identity.member_notes for select to authenticated
  using (business_id = any ((select platform.my_business_ids_with('team.manage'))::uuid[]));
create policy time_off_read on identity.time_off for select to authenticated
  using (business_id = any ((select platform.my_business_ids_with('job.view_all'))::uuid[]));

-- Is this person on the business's team now, turned on or off? Granted to no one.
create function identity.is_on_team(business uuid, person uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from identity.memberships m
      join identity.users u on u.id = m.user_id and u.deleted_at is null
     where m.business_id = is_on_team.business and m.user_id = is_on_team.person
       and m.deleted_at is null)
$$;

create function identity.set_member_notes(business uuid, member uuid, notes text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  wanted text := nullif(btrim(set_member_notes.notes), '');
begin
  if not platform.can(set_member_notes.business, 'team.manage') then
    raise exception 'only someone who manages the team can write notes'
      using errcode = 'insufficient_privilege';
  end if;
  -- Waits for an erase of the person, so no note is written after it.
  perform 1 from identity.memberships m
   where m.business_id = set_member_notes.business and m.user_id = set_member_notes.member
     for update;
  if not identity.is_on_team(set_member_notes.business, set_member_notes.member) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if wanted is null then
    delete from identity.member_notes n
     where n.business_id = set_member_notes.business and n.user_id = set_member_notes.member;
  else
    insert into identity.member_notes as n (business_id, user_id, notes)
    values (set_member_notes.business, set_member_notes.member, wanted)
    on conflict on constraint member_notes_one
      do update set notes = excluded.notes, updated_at = now()
      where n.notes is distinct from excluded.notes;
  end if;
  return jsonb_build_object('outcome', 'saved', 'user_id', set_member_notes.member, 'notes', wanted);
end
$$;

create function identity.time_off_answer(saved identity.time_off) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'user_id', saved.user_id,
                            'first_day', saved.first_day, 'last_day', saved.last_day)
$$;

-- Days off that end on `from_day` or later, first day first.
create function identity.list_time_off(business uuid, from_day date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(list_time_off.business, 'job.view_all') then
    raise exception 'only someone who sees all jobs can see who is off'
      using errcode = 'insufficient_privilege';
  end if;
  return (
    select coalesce(jsonb_agg(identity.time_off_answer(t) order by t.first_day, t.id), '[]')
      from identity.time_off t
     where t.business_id = list_time_off.business and t.last_day >= list_time_off.from_day
       and identity.is_on_team(t.business_id, t.user_id));
end
$$;

-- `id` is the caller's, so the same request again answers the saved row.
create function identity.add_time_off(business uuid, id uuid, member uuid, first_day date, last_day date)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved identity.time_off;
begin
  if not platform.can(add_time_off.business, 'team.manage') then
    raise exception 'only someone who manages the team can add days off'
      using errcode = 'insufficient_privilege';
  end if;
  -- One at a time per person, so two overlapping requests can't both pass the check below.
  perform 1 from identity.memberships m
   where m.business_id = add_time_off.business and m.user_id = add_time_off.member
     for update;
  if not identity.is_on_team(add_time_off.business, add_time_off.member) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select t.* into saved from identity.time_off t where t.id = add_time_off.id;
  if found then
    if (saved.business_id, saved.user_id, saved.first_day, saved.last_day)
       is distinct from (add_time_off.business, add_time_off.member, add_time_off.first_day,
                         add_time_off.last_day) then
      return jsonb_build_object('outcome', 'id_taken');
    end if;
    return jsonb_build_object('outcome', 'saved', 'time_off', identity.time_off_answer(saved));
  end if;
  if exists (select 1 from identity.time_off t
              where t.business_id = add_time_off.business and t.user_id = add_time_off.member
                and t.first_day <= add_time_off.last_day and t.last_day >= add_time_off.first_day) then
    return jsonb_build_object('outcome', 'overlaps');
  end if;
  insert into identity.time_off (id, business_id, user_id, first_day, last_day, created_by)
  values (add_time_off.id, add_time_off.business, add_time_off.member, add_time_off.first_day,
          add_time_off.last_day, auth.uid())
  returning * into saved;
  return jsonb_build_object('outcome', 'saved', 'time_off', identity.time_off_answer(saved));
end
$$;

-- Already gone answers the same, so a retry is safe.
create function identity.remove_time_off(business uuid, id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not platform.can(remove_time_off.business, 'team.manage') then
    raise exception 'only someone who manages the team can remove days off'
      using errcode = 'insufficient_privilege';
  end if;
  delete from identity.time_off t
   where t.id = remove_time_off.id and t.business_id = remove_time_off.business;
end
$$;

revoke execute on function identity.is_on_team(uuid, uuid), identity.time_off_answer(identity.time_off),
  identity.set_member_notes(uuid, uuid, text), identity.list_time_off(uuid, date),
  identity.add_time_off(uuid, uuid, uuid, date, date), identity.remove_time_off(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function identity.set_member_notes(uuid, uuid, text), identity.list_time_off(uuid, date),
  identity.add_time_off(uuid, uuid, uuid, date, date), identity.remove_time_off(uuid, uuid) to jovi_api;

-- As 20261221030000, with the notes.
create or replace function identity.team_members(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  answer jsonb;
begin
  if not platform.can(team_members.business, 'team.manage') then
    raise exception 'only someone who manages the team can read it'
      using errcode = 'insufficient_privilege';
  end if;

  with member as (
    select m.user_id, u.name, u.phone, r.key as role_key, r.name as role_name,
           exists (select 1 from identity.role_permissions rp
                    where rp.business_id = m.business_id and rp.role_id = m.role_id
                      and rp.permission_key = 'business.manage' and rp.deleted_at is null) as manages,
           exists (select 1 from identity.role_permissions rp
                    where rp.business_id = m.business_id and rp.role_id = m.role_id
                      and rp.permission_key = 'job.accept' and rp.deleted_at is null) as takes_jobs,
           m.active, m.tech_percent,
           coalesce(m.tech_percent, b.default_tech_percent) as percent_in_use,
           coalesce(o.open_jobs, 0) as open_jobs,
           l.email as login_email, n.notes
      from identity.memberships m
      join identity.users u on u.id = m.user_id and u.deleted_at is null
      join identity.roles r on r.id = m.role_id
      join identity.businesses b on b.id = m.business_id
      left join identity.user_logins l on l.user_id = m.user_id
      left join identity.member_notes n on n.business_id = m.business_id and n.user_id = m.user_id
      left join jobs.open_job_counts(team_members.business) o on o.tech_id = m.user_id
     where m.business_id = team_members.business and m.deleted_at is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', user_id, 'name', name, 'phone', phone, 'role_key', role_key,
           'role_name', role_name, 'manages', manages, 'takes_jobs', takes_jobs, 'active', active,
           'tech_percent', tech_percent, 'percent_in_use', percent_in_use, 'open_jobs', open_jobs,
           'login_email', login_email, 'notes', notes)
           order by manages desc, active desc, name, user_id), '[]'::jsonb)
    into answer from member;
  return answer;
end
$$;

-- As 20261223200000, and the notes and days off go too.
create or replace function identity.erase_member_data(
  business uuid, person uuid, at timestamptz, as_of timestamptz default 'infinity') returns void
language plpgsql security definer set search_path = '' as $$
declare
  membership identity.memberships;
  kept_phone text;
  kept_email text;
  wiped boolean;
begin
  -- The newest membership of the person here, live or ended.
  select m.* into membership from identity.memberships m
   where m.business_id = erase_member_data.business and m.user_id = erase_member_data.person
   order by m.deleted_at is null desc, m.created_at desc, m.id desc
   limit 1;

  -- Read before the login may go below.
  select u.phone, l.email into kept_phone, kept_email
    from identity.users u left join identity.user_logins l on l.user_id = u.id
   where u.id = erase_member_data.person;

  -- The answer goes on the list, so a replay in an older or newer copy decides the same (B412).
  wiped := identity.wipes_login(erase_member_data.business, erase_member_data.person,
                                erase_member_data.at, erase_member_data.as_of);
  if wiped then
    perform identity.erase_login(erase_member_data.person, erase_member_data.at);
  end if;

  if membership.deleted_at is null then
    update identity.memberships m set active = false, deleted_at = erase_member_data.at
     where m.id = membership.id;
  end if;
  -- An open invite would let them join back on their own.
  update identity.invites i set deleted_at = erase_member_data.at
   where i.business_id = erase_member_data.business
     and (i.phone = kept_phone or i.email = kept_email)
     and i.created_at <= erase_member_data.as_of and i.deleted_at is null and i.used_at is null;
  -- The B261 order: waiting offers close first, then accepted jobs go back.
  perform dispatch.close_open_offers(erase_member_data.business, erase_member_data.person);
  perform dispatch.unassign_not_started(erase_member_data.business, erase_member_data.person);
  perform identity.end_sessions_if_no_business(erase_member_data.person);

  perform jobs.erase_member_points(erase_member_data.business, erase_member_data.person);

  -- The person's other personal values here (audit.columns personal, rows that may change).
  update ledger.fix_requests f set note = null
   where f.business_id = erase_member_data.business and f.tech_id = erase_member_data.person
     and f.note is not null;
  delete from jobs.picked_places p
   where p.business_id = erase_member_data.business and p.user_id = erase_member_data.person;
  delete from identity.member_notes n
   where n.business_id = erase_member_data.business and n.user_id = erase_member_data.person;
  delete from identity.time_off t
   where t.business_id = erase_member_data.business and t.user_id = erase_member_data.person;
  delete from messaging.quiet_hours q
   where q.business_id = erase_member_data.business and q.user_id = erase_member_data.person;
  -- B327: feedback text and device are personal. Kept rows stay findable by sender id.
  update support.feedback f set text = 'Removed', device = 'Removed'
   where f.business_id = erase_member_data.business and f.user_id = erase_member_data.person
     and (f.text <> 'Removed' or f.device <> 'Removed');

  insert into identity.erased_members (business_id, user_id, erased_at, login_wiped)
  values (erase_member_data.business, erase_member_data.person, erase_member_data.at, wiped)
  on conflict do nothing;
end
$$;

-- As 20261223200000: notes or days off left in a restored copy are a reason to erase again.
create or replace function identity.re_erase_member(
  business uuid, person uuid, at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  here boolean;
  login_left boolean;
begin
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
