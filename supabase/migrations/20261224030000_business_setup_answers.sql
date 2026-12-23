-- The business keeps what the owner said in setup (B537): its trade, and whether they work alone.
-- Both null when not known, and null behaves as before. Nothing is filled in for older businesses.
-- Spec: agent-os/specs/2026-12-23-2030-business-keeps-trade

-- Adding the columns takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- Only the shape is checked: the API holds the list of trades, so a new one needs no migration.
-- 20261224030100 validates it.
alter table identity.businesses
  add column trade text,
  add column works_alone boolean,
  add constraint businesses_trade_check check (trade ~ '^[a-z][a-z_]{0,39}$') not valid;

-- Business settings: not personal.
insert into audit.columns (table_name, column_name, personal) values
  ('identity.businesses', 'trade', false),
  ('identity.businesses', 'works_alone', false);

-- Both functions below are dropped and made again in this one transaction. The new value has a
-- default, so the API version still running can go on calling them without it.
drop function identity.create_business(uuid, text, text, smallint);

-- As 20261223213300, plus new_trade, saved and answered.
create function identity.create_business(
  new_id uuid, new_name text, new_time_zone text, new_tech_percent smallint,
  new_trade text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  saved identity.businesses;
  person identity.users;
  verified_phone text;
  owner_role uuid;
  tech_role uuid;
begin
  if caller is null then
    raise exception 'sign in first' using errcode = 'insufficient_privilege';
  end if;
  -- Two taps with the same id wait here, so the second one answers existing, not a key error.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new_id::text, 0));

  select * into saved from identity.businesses b where b.id = new_id;
  if found then
    if saved.deleted_at is null and exists (
         select 1 from identity.memberships m
           join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
          where m.business_id = new_id and m.user_id = caller and r.key = 'owner'
            and m.deleted_at is null and r.deleted_at is null) then
      -- The first trade stays, as its pack does. After other there are no job types to mix with, so
      -- the new one takes over. The lock above holds until commit, so two at once can't both.
      if saved.trade = 'other' and new_trade <> 'other' and platform.can(new_id, 'business.manage') then
        update identity.businesses b set trade = new_trade where b.id = new_id returning * into saved;
      end if;
      return jsonb_build_object('outcome', 'existing', 'business', jsonb_build_object(
        'id', saved.id, 'name', saved.name, 'time_zone', saved.time_zone,
        'default_tech_percent', saved.default_tech_percent, 'trade', saved.trade));
    end if;
    return jsonb_build_object('outcome', 'id_taken');
  end if;

  -- At most 5 live businesses owned per person (see 20261214141000 for why the lock and read committed).
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('create_business:caller:' || caller::text, 0));
  if (select count(*) from identity.memberships m
        join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
        join identity.businesses b on b.id = m.business_id
       where m.user_id = caller and r.key = 'owner'
         and m.deleted_at is null and r.deleted_at is null and b.deleted_at is null) >= 5 then
    return jsonb_build_object('outcome', 'business_limit_reached');
  end if;

  -- The API checks names with Intl; this list is the one Postgres uses, so it has the last word.
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new_time_zone) then
    return jsonb_build_object('outcome', 'unknown_time_zone');
  end if;

  -- B356: held until commit, so a delete of this person either comes first (we see deleted_at)
  -- or waits and then closes the business made here.
  select * into person from identity.users u where u.id = caller for share;
  if not found then
    select identity.e164_of_auth_phone(a.phone) into verified_phone
      from auth.users a where a.id = caller and a.phone_confirmed_at is not null;
    if verified_phone is null then
      return jsonb_build_object('outcome', 'phone_not_verified');
    end if;
    -- B363: a create or delete that made the row first is waited for here, then read again.
    insert into identity.users (id, phone) values (caller, verified_phone) on conflict (id) do nothing;
    select * into person from identity.users u where u.id = caller for share;
  end if;
  if person.deleted_at is not null then
    return jsonb_build_object('outcome', 'phone_not_verified');
  end if;

  insert into identity.businesses (id, name, time_zone, default_tech_percent, trade)
    values (new_id, btrim(new_name), new_time_zone, new_tech_percent, new_trade)
    returning * into saved;
  insert into identity.roles (business_id, key, name) values (new_id, 'owner', 'Owner')
    returning id into owner_role;
  insert into identity.roles (business_id, key, name) values (new_id, 'technician', 'Technician')
    returning id into tech_role;
  -- 8.6: the owner holds every action; a tech accepts, moves and closes their own jobs, sees
  -- their own balance and adds a job for themself (B435).
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select new_id, owner_role, p.key from identity.permissions p;
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select new_id, tech_role, k
      from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own',
                        'job.add_own']) k;
  insert into identity.memberships (business_id, user_id, role_id) values (new_id, caller, owner_role);

  return jsonb_build_object('outcome', 'created', 'business', jsonb_build_object(
    'id', saved.id, 'name', saved.name, 'time_zone', saved.time_zone,
    'default_tech_percent', saved.default_tech_percent, 'trade', saved.trade));
end
$$;

revoke execute on function
  identity.create_business(uuid, text, text, smallint, text)
  from public, anon, authenticated, service_role;
grant execute on function
  identity.create_business(uuid, text, text, smallint, text)
  to jovi_api;

-- The answer both details functions give, now with trade and works_alone.
create or replace function identity.business_details_json(saved identity.businesses) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'id', saved.id, 'name', saved.name, 'phone', saved.phone, 'time_zone', saved.time_zone,
    'address', case when saved.address_street is null then null else jsonb_build_object(
      'street', saved.address_street, 'unit', saved.address_unit, 'city', saved.address_city,
      'region', saved.address_region, 'postal_code', saved.address_postal_code,
      'country', saved.address_country) end,
    'google_place', case when saved.google_place_id is null then null else jsonb_build_object(
      'place_id', saved.google_place_id, 'name', saved.google_place_name,
      'address', saved.google_place_address) end,
    'settle_up_weekday', saved.settle_up_weekday,
    'trade', saved.trade, 'works_alone', saved.works_alone)
$$;

drop function
  identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean, smallint);

-- As 20261221063000, plus new_works_alone: null keeps the answer.
create function identity.update_business(
  business uuid, new_name text, new_phone text, clear_phone boolean, new_time_zone text,
  new_address jsonb, clear_address boolean, new_google_place jsonb, clear_google_place boolean,
  new_settle_up_weekday smallint, new_works_alone boolean default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved identity.businesses;
  wanted identity.businesses;
begin
  select * into saved from identity.businesses b
   where b.id = update_business.business and b.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(saved.id, 'business.manage') then
    raise exception 'only someone who manages the business can change its details'
      using errcode = 'insufficient_privilege';
  end if;

  -- The API checks these too; here a direct caller gets an outcome, not a raw check error.
  if new_name is not null and length(btrim(new_name)) not between 1 and 80 then
    return jsonb_build_object('outcome', 'invalid_name');
  end if;
  -- The API checks names with Intl; this list is the one Postgres uses, so it has the last word.
  if new_time_zone is not null
     and not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new_time_zone) then
    return jsonb_build_object('outcome', 'unknown_time_zone');
  end if;

  wanted := saved;
  wanted.name := coalesce(btrim(new_name), saved.name);
  wanted.phone := case when clear_phone then null else coalesce(new_phone, saved.phone) end;
  wanted.time_zone := coalesce(new_time_zone, saved.time_zone);
  wanted.settle_up_weekday := coalesce(new_settle_up_weekday, saved.settle_up_weekday);
  wanted.works_alone := coalesce(new_works_alone, saved.works_alone);
  if clear_address then
    wanted.address_street := null;
    wanted.address_unit := null;
    wanted.address_city := null;
    wanted.address_region := null;
    wanted.address_postal_code := null;
    wanted.address_country := null;
  elsif new_address is not null then
    wanted.address_street := nullif(btrim(new_address ->> 'street'), '');
    wanted.address_unit := nullif(btrim(new_address ->> 'unit'), '');
    wanted.address_city := nullif(btrim(new_address ->> 'city'), '');
    wanted.address_region := nullif(btrim(new_address ->> 'region'), '');
    wanted.address_postal_code := nullif(btrim(new_address ->> 'postal_code'), '');
    wanted.address_country := new_address ->> 'country';
    if num_nulls(wanted.address_street, wanted.address_city, wanted.address_region,
                 wanted.address_postal_code, wanted.address_country) > 0
       or length(wanted.address_street) > 200 or coalesce(length(wanted.address_unit), 0) > 50
       or length(wanted.address_city) > 100 or length(wanted.address_region) > 100
       or length(wanted.address_postal_code) > 20 or wanted.address_country !~ '^[A-Z]{2}$' then
      return jsonb_build_object('outcome', 'invalid_address');
    end if;
  end if;
  if clear_google_place then
    wanted.google_place_id := null;
    wanted.google_place_name := null;
    wanted.google_place_address := null;
  elsif new_google_place is not null then
    wanted.google_place_id := new_google_place ->> 'place_id';
    wanted.google_place_name := nullif(btrim(new_google_place ->> 'name'), '');
    wanted.google_place_address := nullif(btrim(new_google_place ->> 'address'), '');
    if wanted.google_place_id is null or wanted.google_place_id !~ '^[A-Za-z0-9_-]{1,255}$'
       or wanted.google_place_name is null or length(wanted.google_place_name) > 200
       or coalesce(length(wanted.google_place_address), 0) > 300 then
      return jsonb_build_object('outcome', 'invalid_google_place');
    end if;
  end if;

  if (wanted.name, wanted.phone, wanted.time_zone, wanted.address_street, wanted.address_unit,
      wanted.address_city, wanted.address_region, wanted.address_postal_code,
      wanted.address_country, wanted.google_place_id, wanted.google_place_name,
      wanted.google_place_address, wanted.settle_up_weekday, wanted.works_alone)
     is distinct from
     (saved.name, saved.phone, saved.time_zone, saved.address_street, saved.address_unit,
      saved.address_city, saved.address_region, saved.address_postal_code,
      saved.address_country, saved.google_place_id, saved.google_place_name,
      saved.google_place_address, saved.settle_up_weekday, saved.works_alone) then
    update identity.businesses b
       set name = wanted.name, phone = wanted.phone, time_zone = wanted.time_zone,
           address_street = wanted.address_street, address_unit = wanted.address_unit,
           address_city = wanted.address_city, address_region = wanted.address_region,
           address_postal_code = wanted.address_postal_code,
           address_country = wanted.address_country,
           google_place_id = wanted.google_place_id,
           google_place_name = wanted.google_place_name,
           google_place_address = wanted.google_place_address,
           settle_up_weekday = wanted.settle_up_weekday,
           works_alone = wanted.works_alone
     where b.id = saved.id
    returning * into saved;
  end if;

  return jsonb_build_object('outcome', 'updated', 'business', identity.business_details_json(saved));
end
$$;

revoke execute on function
  identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean, smallint, boolean)
  from public, anon, authenticated, service_role;
grant execute on function
  identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean, smallint, boolean)
  to jovi_api;

-- As 20261222160210, plus works_alone. create or replace keeps the grants (none).
create or replace function identity.get_started_signals(business uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'invite_tech',
      exists (select 1 from identity.invites i where i.business_id = get_started_signals.business)
      or exists (select 1 from identity.memberships m
                   join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
                  where m.business_id = get_started_signals.business and r.key = 'technician'),
    'split_saved',
      exists (select 1 from audit.log l
                join identity.businesses b on b.id = l.business_id
               where l.business_id = get_started_signals.business
                 and l.occurred_at > b.created_at
                 and l.table_name in ('identity.businesses', 'identity.memberships')
                 and l.action in ('identity.businesses.update', 'identity.memberships.update')
                 and case l.table_name
                       when 'identity.businesses' then 'default_tech_percent' = any (l.changed_columns)
                       else 'tech_percent' = any (l.changed_columns)
                            and not 'active' = any (l.changed_columns)
                     end),
    'works_alone',
      coalesce((select b.works_alone from identity.businesses b
                 where b.id = get_started_signals.business), false))
$$;

-- analytics.get_started with only the steps this owner needs: while they work alone and never
-- invited a tech, not the two about techs. The checks and errors are analytics.get_started's.
create function analytics.get_started_needed(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  answer jsonb := analytics.get_started(get_started_needed.business);
  needed jsonb;
  done_count integer;
  all_done boolean;
begin
  if answer ->> 'outcome' <> 'ok'
     or answer -> 'steps' @> '[{"key": "invite_tech", "done": true}]'
     or not (identity.get_started_signals(get_started_needed.business) ->> 'works_alone')::boolean then
    return answer;
  end if;
  -- Same keys as getStartedTechStepKeys in @jovi/shared.
  select jsonb_agg(s.step order by s.n), count(*) filter (where (s.step ->> 'done')::boolean),
         bool_and((s.step ->> 'done')::boolean)
    into needed, done_count, all_done
    from jsonb_array_elements(answer -> 'steps') with ordinality s(step, n)
   where s.step ->> 'key' not in ('invite_tech', 'settle_up');
  return answer || jsonb_build_object(
    'steps', needed, 'done_count', done_count, 'all_done', all_done,
    'show', not (answer ->> 'hidden')::boolean and not all_done);
end
$$;

revoke execute on function analytics.get_started_needed(uuid)
  from public, anon, authenticated, service_role;
grant execute on function analytics.get_started_needed(uuid) to jovi_api;
