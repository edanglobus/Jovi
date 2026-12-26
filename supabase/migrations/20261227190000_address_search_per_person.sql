-- How many new address searches one person may start in a UTC day, in all their businesses (B734).
-- Spec: agent-os/specs/2026-12-25-2350-paid-features/b734.md

-- The new column waits for running calls: fail instead of blocking them.
set local lock_timeout = '5s';

-- New uses one person may start in a UTC day. Null: no number. It counts keys, not units, so only
-- a feature where one key covers some calls can have it.
alter table billing.features
  add column person_day_limit integer check (person_day_limit > 0),
  add constraint features_person_day_needs_calls
    check (person_day_limit is null or calls_per_unit is not null);
update billing.features set person_day_limit = 100 where key = 'address_search';

-- Whose count and which day, with no user id in it. Plain sha256: the id is a random uuid, so it
-- can't be guessed back, and the database must not get the API's secret.
create function billing.person_day_key(person uuid, feature text, day date) returns text
language sql stable set search_path = '' as $$
  select encode(sha256(convert_to(
    person::text || ':' || feature || ':' || to_char(day, 'YYYY-MM-DD'), 'UTF8')), 'hex')
$$;

-- Takes one hit back from a window that has not ended. The last hit ends the window and keeps the
-- row: a take that waits for a deleted row would count nothing. '-infinity' and not now(): a
-- waiting take may have started before this one, so now() would still look open to it.
-- One take can still go uncounted: it finds the ended row, and the clean up of the limits deletes it
-- before the take locks it. Rare, one search for one person, and the month and the day still count it.
create function platform.give_back_rate_limit(name text, key_hmac text) returns void
language sql set search_path = '' as $$
  update platform.rate_limit_counters r
     set hits = greatest(r.hits - 1, 1),
         ends_at = case when r.hits > 1 then r.ends_at else '-infinity' end
   where r.name = give_back_rate_limit.name and r.key_hmac = give_back_rate_limit.key_hmac
     and r.ends_at > now()
$$;

-- Only billing calls them, as the owner.
revoke execute on function billing.person_day_key(uuid, text, date),
    platform.give_back_rate_limit(text, text)
  from public, anon, authenticated, service_role, jovi_api;

-- As before (B679), plus one person's number. Same signature: the grants stay.
-- Lock order: key row, person row, month row, day row.
create or replace function billing.take_at(business uuid, feature text, key text, units integer, at timestamptz)
returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  this_month date := date_trunc('month', take_at.at at time zone 'utc')::date;
  this_day date := (take_at.at at time zone 'utc')::date;
  rule record;
  kept billing.usage_keys;
  person uuid := auth.uid();
  person_key text;
  result text := 'taken';
begin
  if take_at.units is null or take_at.units not between 1 and 100
     or take_at.key is null or take_at.key !~ '^[A-Za-z0-9:_.-]{1,200}$' then
    raise exception 'units or key not valid' using errcode = '22023';
  end if;

  -- Read live, not saved with the key: a feature turned off or paused stops the next call.
  select r.is_on, r.month_limit, f.paused_since, f.day_limit, f.calls_per_unit, f.person_day_limit
    into rule
    from billing.rules_of(take_at.business, take_at.at) r
    join billing.features f on f.key = r.feature
   where r.feature = take_at.feature;
  if rule.is_on is not true then
    return jsonb_build_object('outcome', 'not_in_plan');
  end if;
  if rule.paused_since is not null then
    return jsonb_build_object('outcome', 'paused');
  end if;

  -- The second of two at once waits here. A loop: the clean up may delete the key in between.
  loop
    insert into billing.usage_keys (business_id, feature, key, answer, units, calls, counted_at)
    values (take_at.business, take_at.feature, take_at.key, 'taken', take_at.units, 1, take_at.at)
    on conflict do nothing;
    exit when found;
    select * into kept from billing.usage_keys k
     where k.business_id = take_at.business and k.feature = take_at.feature and k.key = take_at.key
       for update;
    exit when found;
  end loop;

  if kept.key is not null then
    -- A text's refusal is kept, or a retry would send it late. A session (it has calls_per_unit) is
    -- asked again: the limit may be higher now, or the month new.
    if kept.answer <> 'taken' and rule.calls_per_unit is null then
      return jsonb_build_object('outcome', kept.answer);
    end if;
    if kept.answer = 'taken' and not kept.given_back
       and (rule.calls_per_unit is null or kept.calls < rule.calls_per_unit) then
      update billing.usage_keys k set calls = k.calls + 1
       where k.business_id = take_at.business and k.feature = take_at.feature and k.key = take_at.key;
      return jsonb_build_object('outcome', 'taken');
    end if;
  end if;

  -- One person's number, in all their businesses. Before the month row: a refused person who types on
  -- never holds up their business, or everyone.
  if rule.person_day_limit is not null and person is not null then
    person_key := billing.person_day_key(person, take_at.feature, this_day);
    if (select w.full_at from platform.take_rate_limits_wait(
          array['paid_feature_person_day'], array[person_key], array[rule.person_day_limit],
          array[least(greatest(ceil(extract(epoch from
            ((this_day + 1)::timestamp at time zone 'utc') - take_at.at) * 1000), 1000), 86400000)::integer]
        ) w) > 0 then
      result := 'limit_reached';
    end if;
  end if;

  if result = 'taken' then
    insert into billing.usage (business_id, feature, month, used)
    values (take_at.business, take_at.feature, this_month, 0)
    on conflict do nothing;
    update billing.usage u set used = u.used + take_at.units
     where u.business_id = take_at.business and u.feature = take_at.feature and u.month = this_month
       and (rule.month_limit is null or u.used + take_at.units <= rule.month_limit);
    if not found then
      result := 'limit_reached';
    else
      insert into billing.usage_days (feature, day, used)
      values (take_at.feature, this_day, 0)
      on conflict do nothing;
      update billing.usage_days d set used = d.used + take_at.units
       where d.feature = take_at.feature and d.day = this_day
         and (rule.day_limit is null or d.used + take_at.units <= rule.day_limit);
      if not found then
        result := 'paused';
        update billing.usage u set used = u.used - take_at.units
         where u.business_id = take_at.business and u.feature = take_at.feature
           and u.month = this_month;
        -- Full only with nothing left: more units than are left may be refused while one still fits.
        -- Many refused at once: they wait on the day row, and only the first finds it empty. After it
        -- no refusal locks the row.
        update billing.usage_days d set full_at = take_at.at
         where d.feature = take_at.feature and d.day = this_day and d.full_at is null
           and d.used >= rule.day_limit;
        if found then
          -- The outbox needs a business: the one refused first, by chance. Never name it.
          insert into platform.outbox (business_id, name, payload, occurred_at)
          values (take_at.business, 'PaidFeatureDayFull',
                  jsonb_build_object('feature', take_at.feature, 'day', this_day, 'limit', rule.day_limit),
                  take_at.at);
        end if;
      end if;
    end if;
    if result <> 'taken' and person_key is not null then
      perform platform.give_back_rate_limit('paid_feature_person_day', person_key);
    end if;
  end if;

  update billing.usage_keys k
     set answer = result, units = take_at.units, calls = 1, counted_at = take_at.at,
         given_back = false
   where k.business_id = take_at.business and k.feature = take_at.feature and k.key = take_at.key;
  return jsonb_build_object('outcome', result);
end
$$;

-- As before (B677), plus the person's one. Same lock order as take_at.
create or replace function billing.give_back(business uuid, feature text, key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  kept billing.usage_keys;
begin
  if auth.uid() is not null
     and (give_back.business = any (platform.my_business_ids())) is not true then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  select * into kept from billing.usage_keys k
   where k.business_id = give_back.business and k.feature = give_back.feature
     and k.key = give_back.key
     for update;
  if not found or kept.answer <> 'taken' or kept.given_back or kept.calls > 1 then
    return jsonb_build_object('outcome', 'nothing');
  end if;
  -- The caller is nearly always who was counted: this unit covered one call. With two people on one
  -- token, a late give back can meet the other's new unit: then the caller's count goes down, by one.
  if auth.uid() is not null then
    perform platform.give_back_rate_limit('paid_feature_person_day',
      billing.person_day_key(auth.uid(), kept.feature, (kept.counted_at at time zone 'utc')::date));
  end if;
  update billing.usage u set used = greatest(u.used - kept.units, 0)
   where u.business_id = kept.business_id and u.feature = kept.feature
     and u.month = date_trunc('month', kept.counted_at at time zone 'utc')::date;
  update billing.usage_days d set used = greatest(d.used - kept.units, 0)
   where d.feature = kept.feature and d.day = (kept.counted_at at time zone 'utc')::date;
  update billing.usage_keys k set given_back = true
   where k.business_id = kept.business_id and k.feature = kept.feature and k.key = kept.key;
  return jsonb_build_object('outcome', 'given_back');
end
$$;
