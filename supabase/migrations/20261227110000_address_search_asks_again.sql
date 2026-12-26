-- An address search that was refused is asked again (B678): the apps keep one session token for as
-- long as a field is open, and its refusal was kept for 35 days. One condition of take_at changes;
-- the signature, and so the grants, stay.
-- Spec: agent-os/specs/2026-12-25-2350-paid-features/b678.md

create or replace function billing.take_at(business uuid, feature text, key text, units integer, at timestamptz)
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
