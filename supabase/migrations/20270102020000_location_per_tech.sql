-- Location is off for everyone, and the owner turns it on per tech (B802). An accepted job says if On my
-- way will email the customer (B804). Spec: agent-os/specs/2026-12-26-2300-location-per-tech

set local lock_timeout = '5s';

-- A member may read their own: the app asks them for their location only while it is on.
alter table identity.memberships add column location_on boolean not null default false;
insert into audit.columns (table_name, column_name, personal) values
  ('identity.memberships', 'location_on', false);

create function identity.set_member_location(business uuid, member uuid, location_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not platform.can(set_member_location.business, 'team.manage') then
    raise exception 'only someone who manages the team can turn location on'
      using errcode = 'insufficient_privilege';
  end if;
  if not identity.is_on_team(set_member_location.business, set_member_location.member) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  update identity.memberships m set location_on = set_member_location.location_on, updated_at = now()
   where m.business_id = set_member_location.business and m.user_id = set_member_location.member
     and m.deleted_at is null and m.location_on is distinct from set_member_location.location_on;
  return jsonb_build_object('outcome', 'saved', 'user_id', set_member_location.member,
                            'location_on', set_member_location.location_on);
end
$$;

-- Door for jobs.move_status_as: may this person's location be saved here? Granted to no one.
create function identity.location_on(business uuid, person uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from identity.memberships m
                  where m.business_id = location_on.business and m.user_id = location_on.person
                    and m.active and m.deleted_at is null and m.location_on)
$$;

-- Turned off, leaving or erased ends it: who comes back starts with location off.
create function identity.end_location() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.location_on := false;
  return new;
end
$$;
create trigger end_location before update of active on identity.memberships
  for each row when (old.active and not new.active) execute function identity.end_location();

-- From 20261215231000, now it measures only while location is on.
create or replace function dispatch.offer_point(business uuid, job uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  mine dispatch.job_offers;
  place jsonb;
  counted integer;
begin
  if not platform.can(offer_point.business, 'job.accept') then
    raise exception 'only someone who accepts jobs has offers'
      using errcode = 'insufficient_privilege';
  end if;
  select * into mine from dispatch.job_offers o
   where o.job_id = offer_point.job and o.business_id = offer_point.business
     and o.tech_id = auth.uid() and o.answer is null;
  if mine.id is null or jobs.dispatch_view(offer_point.business, offer_point.job) is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Turned off since the phone read its list: not measured.
  if not identity.location_on(offer_point.business, auth.uid()) then
    return jsonb_build_object('outcome', 'found', 'point', null);
  end if;
  place := jobs.offer_place(offer_point.business, offer_point.job);
  if place is null then
    return jsonb_build_object('outcome', 'found', 'point', null);
  end if;
  -- One atomic take: a full count of this sending updates nothing, so no row comes back.
  insert into dispatch.offer_measures as m (business_id, offer_id, sent_at, hits)
  values (mine.business_id, mine.id, mine.sent_at, 1)
  on conflict (business_id, offer_id) do update
     set hits = case when m.sent_at = excluded.sent_at then m.hits + 1 else 1 end,
         sent_at = excluded.sent_at
   where m.sent_at <> excluded.sent_at or m.hits < 10
  returning m.hits into counted;
  if counted is null then
    return jsonb_build_object('outcome', 'rate_limited');
  end if;
  return jsonb_build_object('outcome', 'found', 'point',
    jsonb_build_object('lat', place -> 'lat', 'lng', place -> 'lng'));
end
$$;

-- Door for jobs.work_view: would an email reach this customer? Theirs is saved, they did not unsubscribe, and
-- the business has the postal address every customer email needs (composeCustomerEmail). Granted to no one.
create function messaging.reaches_customer(business uuid, customer uuid) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(
    (select not exists (select 1 from messaging.email_suppressions s
                         where s.business_id = reaches_customer.business
                           and s.email_hash = messaging.email_hash(e.email))
       from (select customers.email_of(reaches_customer.business, reaches_customer.customer) as email) e
      where e.email is not null
        and jsonb_typeof(identity.business_for_email(reaches_customer.business) -> 'address') = 'object'), false)
$$;

-- From 20261227010100, now with location_on.
create or replace function identity.my_businesses() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'owner', r.key = 'owner',
                                               'features', billing.features_on(b.id),
                                               'locationOn', m.location_on)
                            order by b.name, b.id), '[]'::jsonb)
    from identity.memberships m
    join identity.businesses b on b.id = m.business_id and b.deleted_at is null
    join identity.roles r on r.business_id = m.business_id and r.id = m.role_id and r.deleted_at is null
    join identity.users u on u.id = m.user_id and u.deleted_at is null
   where m.user_id = auth.uid()
     and m.active
     and m.deleted_at is null
$$;

-- From 20261226010000, now with location_on.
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
           m.active, m.tech_percent, m.location_on,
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
           'login_email', login_email, 'notes', notes, 'location_on', location_on)
           order by manages desc, active desc, name, user_id), '[]'::jsonb)
    into answer from member;
  return answer;
end
$$;

-- From 20261226170000. Now a point is saved only while location is on for the person.
create or replace function jobs.move_status_as(
  business uuid, job uuid, person uuid, to_status text, lat double precision, lng double precision,
  accuracy_m double precision
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  current jobs.jobs;
begin
  perform platform.need_person(move_status_as.person);
  if move_status_as.to_status is null or move_status_as.to_status not in ('on_the_way', 'arrived') then
    raise exception 'a job moves here only to on_the_way or arrived, not %', move_status_as.to_status
      using errcode = 'invalid_parameter_value';
  end if;
  select * into current from jobs.jobs j
   where j.id = move_status_as.job and j.business_id = move_status_as.business and j.deleted_at is null
     and (j.tech_id is not distinct from move_status_as.person
          or (select platform.person_can(move_status_as.person, move_status_as.business, 'job.view_all')))
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status = move_status_as.to_status then
    return jsonb_build_object('outcome', 'moved', 'job', jobs.job_answer_as(current, move_status_as.person));
  end if;
  if not jobs.is_legal_move(current.status, move_status_as.to_status) then
    return jsonb_build_object('outcome', 'illegal');
  end if;

  perform platform.act_as(move_status_as.person);
  perform set_config('jobs.event_point', case
    when move_status_as.lat is not null
         and identity.location_on(move_status_as.business, move_status_as.person) then
    jsonb_build_object('lat', move_status_as.lat, 'lng', move_status_as.lng,
                       'accuracy_m', move_status_as.accuracy_m)::text else '' end, true);
  update jobs.jobs j set status = move_status_as.to_status where j.id = move_status_as.job
    returning * into current;
  perform set_config('jobs.event_point', '', true);
  perform platform.stop_acting();
  return jsonb_build_object('outcome', 'moved', 'job', jobs.job_answer_as(current, move_status_as.person));
end
$$;

-- From 20261226190000, now with will_tell_customer.
create or replace function jobs.work_view(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  mine jobs.jobs;
  kind jsonb;
  contact jsonb;
  is_added boolean;
begin
  if not platform.can(work_view.business, 'job.update_status') then
    raise exception 'only someone who works jobs reads a work view'
      using errcode = 'insufficient_privilege';
  end if;
  select * into mine from jobs.jobs j
   where j.id = work_view.job and j.business_id = work_view.business and j.deleted_at is null
     and j.tech_id = auth.uid() and j.status in ('accepted', 'on_the_way', 'arrived');
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select jsonb_build_object('name', t.name, 'icon', t.icon) into kind from jobs.job_types t
   where t.business_id = mine.business_id and t.id = mine.job_type_id;
  contact := jobs.contact_seen(mine);
  -- An erased customer (B59) or a lost job type: nothing to work from, not a broken answer.
  if kind is null or contact is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if mine.created_by is distinct from auth.uid() then
    contact := contact || '{"email": null}';
  end if;
  is_added := exists (select 1 from jobs.my_typed_contacts() t
                       where t.business_id = mine.business_id and t.job_id = mine.id);
  return jsonb_build_object('outcome', 'found', 'job', jobs.job_answer(mine), 'job_type', kind,
    'custom_field_list', jobs.custom_field_list(mine),
    'is_own_note', jobs.is_own_note(mine),
    -- Both hidden on a job they added: they would tell whether the business knew the customer (B435).
    'customer_not_told', not is_added and jobs.customer_not_told(mine),
    -- A copy never writes to the customer (B661).
    'will_tell_customer', not is_added and not mine.is_copy and mine.status = 'accepted'
      and messaging.reaches_customer(mine.business_id, mine.customer_id),
    'customer', contact);
end
$$;

revoke execute on function identity.set_member_location(uuid, uuid, boolean),
  identity.location_on(uuid, uuid), messaging.reaches_customer(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function identity.set_member_location(uuid, uuid, boolean) to jovi_api;
