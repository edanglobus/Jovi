-- The business's settle-up day (B195, Edan #286): the weekday the owner squares up with techs,
-- Friday by default. Only shown: the API works out the next date in the business time zone, and
-- closing a week stays manual. Spec: agent-os/specs/2026-12-21-0630-settle-up-day
-- 0 Sunday to 6 Saturday, as the API's weekdays. Rows from before get Friday.
alter table identity.businesses
  add column settle_up_weekday smallint not null default 5
    check (settle_up_weekday between 0 and 6);

-- A business setting: not personal.
insert into audit.columns (table_name, column_name, personal) values
  ('identity.businesses', 'settle_up_weekday', false);

-- The answer both details functions give, now with settle_up_weekday.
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
    'settle_up_weekday', saved.settle_up_weekday)
$$;

drop function identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean);

-- As before (20261220202500), plus new_settle_up_weekday: null keeps the day. The column check
-- refuses a day outside 0 to 6 (the API checks first). Same values again change nothing.
create function identity.update_business(
  business uuid, new_name text, new_phone text, clear_phone boolean, new_time_zone text,
  new_address jsonb, clear_address boolean, new_google_place jsonb, clear_google_place boolean,
  new_settle_up_weekday smallint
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
      wanted.google_place_address, wanted.settle_up_weekday)
     is distinct from
     (saved.name, saved.phone, saved.time_zone, saved.address_street, saved.address_unit,
      saved.address_city, saved.address_region, saved.address_postal_code,
      saved.address_country, saved.google_place_id, saved.google_place_name,
      saved.google_place_address, saved.settle_up_weekday) then
    update identity.businesses b
       set name = wanted.name, phone = wanted.phone, time_zone = wanted.time_zone,
           address_street = wanted.address_street, address_unit = wanted.address_unit,
           address_city = wanted.address_city, address_region = wanted.address_region,
           address_postal_code = wanted.address_postal_code,
           address_country = wanted.address_country,
           google_place_id = wanted.google_place_id,
           google_place_name = wanted.google_place_name,
           google_place_address = wanted.google_place_address,
           settle_up_weekday = wanted.settle_up_weekday
     where b.id = saved.id
    returning * into saved;
  end if;

  return jsonb_build_object('outcome', 'updated', 'business', identity.business_details_json(saved));
end
$$;

revoke execute on function
  identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean, smallint)
  from public, anon, authenticated;
grant execute on function
  identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean, smallint)
  to jovi_api;

-- History months answer the settle-up day for every member, owner and tech alike; the rest is
-- as 20261215230000.
create or replace function analytics.history_months(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text;
  this_month date;
  first_month date;
  tech uuid;
begin
  if not coalesce(history_months.business = any (platform.my_business_ids()), false) then
    raise exception 'only a member of the business reads its months'
      using errcode = 'insufficient_privilege';
  end if;
  zone := identity.business_time_zone(history_months.business);
  this_month := date_trunc('month', now() at time zone zone)::date;
  select greatest(date_trunc('month', b.created_at at time zone zone)::date,
                  (this_month - interval '119 months')::date)
    into first_month
    from identity.businesses b where b.id = history_months.business;
  if not platform.can(history_months.business, 'analytics.view_all') then
    tech := auth.uid();
  end if;
  return jsonb_build_object(
    'time_zone', zone,
    'settle_up_weekday', (select b.settle_up_weekday from identity.businesses b
                           where b.id = history_months.business),
    'scope', case when tech is null then 'business' else 'own' end,
    'months', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'month', to_char(m.first_day, 'YYYY-MM'),
                 'revenue_cents', n.numbers -> 'revenue_cents',
                 'jobs_done', n.numbers -> 'jobs_done',
                 'average_cents', n.numbers -> 'average_cents',
                 'business_profit_cents', n.numbers -> 'business_profit_cents',
                 'earnings_cents', n.numbers -> 'earnings_cents',
                 'settlement',
                   case when m.first_day = this_month
                          or ledger.unsettled_in(history_months.business, m.from_at, m.to_at, tech)
                        then 'open' else 'closed' end)
               order by m.first_day desc)
        from (select d::date as first_day,
                     d::timestamp at time zone zone as from_at,
                     (d + interval '1 month')::timestamp at time zone zone as to_at
                from generate_series(this_month, first_month, interval '-1 month') d) m
        cross join lateral (
          select analytics.stats_numbers(history_months.business, m.first_day, tech) as numbers) n),
      '[]'));
end
$$;
