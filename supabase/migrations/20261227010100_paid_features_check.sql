-- B677: the one check of a paid feature. It says who has what and counts each use.
-- Spec: agent-os/specs/2026-12-25-2350-paid-features/b677.md

-- The one place that says who has what: the change of the business that is live at that time,
-- else the plan's line. No line: off.
create function billing.rules_of(business uuid, at timestamptz)
returns table (feature text, is_on boolean, month_limit integer)
language sql stable security definer set search_path = '' as $$
  select f.key,
         coalesce(own.is_on, line.is_on, false),
         case when own.id is null then line.month_limit else own.month_limit end
    from billing.features f
    left join billing.business_plans p on p.business_id = rules_of.business
    left join billing.plan_features line on line.plan = p.plan and line.feature = f.key
    left join billing.business_features own
      on own.business_id = rules_of.business and own.feature = f.key
     and own.deleted_at is null and (own.ends_at is null or own.ends_at > rules_of.at)
$$;

-- Door for identity.my_businesses: the keys that are on. At the limit or paused stays on.
create function billing.features_on(business uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(r.feature order by r.feature), '[]'::jsonb)
    from billing.rules_of(features_on.business, now()) r
   where r.is_on
$$;

-- The body of take, with the time as a parameter for the tests.
-- Lock order, always: key row, month row, day row. One transaction holds one key.
create function billing.take_at(business uuid, feature text, key text, units integer, at timestamptz)
returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  this_month date := date_trunc('month', take_at.at at time zone 'utc')::date;
  this_day date := (take_at.at at time zone 'utc')::date;
  rule record;
  kept billing.usage_keys;
  result text := 'taken';
begin
  if take_at.units is null or take_at.units not between 1 and 100
     or take_at.key is null or take_at.key !~ '^[A-Za-z0-9:_.-]{1,200}$' then
    raise exception 'units or key not valid' using errcode = '22023';
  end if;

  -- Read live, not saved with the key: a feature turned off or paused stops the next call.
  select r.is_on, r.month_limit, f.paused_since, f.day_limit, f.calls_per_unit into rule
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
    if kept.answer <> 'taken' then
      return jsonb_build_object('outcome', kept.answer);
    end if;
    if not kept.given_back and (rule.calls_per_unit is null or kept.calls < rule.calls_per_unit) then
      update billing.usage_keys k set calls = k.calls + 1
       where k.business_id = take_at.business and k.feature = take_at.feature and k.key = take_at.key;
      return jsonb_build_object('outcome', 'taken');
    end if;
  end if;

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
    end if;
  end if;

  update billing.usage_keys k
     set answer = result, units = take_at.units, calls = 1, counted_at = take_at.at,
         given_back = false
   where k.business_id = take_at.business and k.feature = take_at.feature and k.key = take_at.key;
  return jsonb_build_object('outcome', result);
end
$$;

-- May this business use the feature now? Counts it once per key. With a caller, only a live
-- member's own business; with no caller (asSystem) any business.
create function billing.take(business uuid, feature text, key text, units integer default 1)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null
     and (take.business = any (platform.my_business_ids())) is not true then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  return billing.take_at(take.business, take.feature, take.key, take.units, now());
end
$$;

-- A paid call that surely did not happen: its last units go back to the month and the day they
-- were taken from. Only while its last unit covered one call: with more, an earlier call was paid,
-- and giving back would make a loop with no limit. Same lock order as take_at.
create function billing.give_back(business uuid, feature text, key text) returns jsonb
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

-- Not a definer: cron runs it as the owner. The counts in usage and usage_days stay.
create function billing.delete_old_usage_keys() returns integer
language plpgsql set search_path = '' as $$
declare
  deleted integer;
begin
  delete from billing.usage_keys where counted_at < now() - interval '35 days';
  get diagnostics deleted = row_count;
  return deleted;
end
$$;

revoke execute on all functions in schema billing
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function billing.take(uuid, text, text, integer) to jovi_api;
grant execute on function billing.give_back(uuid, text, text) to jovi_api;

select cron.schedule('delete-old-usage-keys', '23 4 * * *',
  'select billing.delete_old_usage_keys()');

-- As before (B80), plus the keys that are on in each business.
create or replace function identity.my_businesses() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'owner', r.key = 'owner',
                                               'features', billing.features_on(b.id))
                            order by b.name, b.id), '[]'::jsonb)
    from identity.memberships m
    join identity.businesses b on b.id = m.business_id and b.deleted_at is null
    join identity.roles r on r.business_id = m.business_id and r.id = m.role_id and r.deleted_at is null
    join identity.users u on u.id = m.user_id and u.deleted_at is null
   where m.user_id = auth.uid()
     and m.active
     and m.deleted_at is null
$$;
