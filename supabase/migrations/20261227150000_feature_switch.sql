-- The switch of a paid feature and its number a day, set by hand with a history, and one event when
-- a day is full (B679).
-- Spec: agent-os/specs/2026-12-25-2350-paid-features/b679.md

-- The new column waits for running calls: fail instead of blocking them.
set local lock_timeout = '5s';

-- When the first use was refused with nothing left that day. Null: not full.
alter table billing.usage_days add column full_at timestamptz;

-- What people changed and why, append-only. No foreign keys, as audit.log: history outlives rows.
create table billing.admin_changes (
  id uuid primary key default platform.uuid_v7(),
  changed_at timestamptz not null default now(),
  -- Null: by hand in the database.
  changed_by uuid,
  -- Null: for every business.
  business_id uuid,
  what text not null check (what ~ '^[a-z_]+\.[a-z_]+$'),
  before jsonb not null,
  after jsonb not null,
  -- Never a customer: it is kept forever.
  reason text not null check (char_length(btrim(reason)) between 3 and 500)
);
create index admin_changes_business on billing.admin_changes (business_id, changed_at desc);

-- RLS on, no policy, no grant, as every table of billing.
alter table billing.admin_changes enable row level security;
revoke all on billing.admin_changes from public, anon, authenticated, service_role, jovi_api;

create function billing.refuse_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'billing.admin_changes is append-only: % is not allowed', tg_op;
end
$$;
create trigger refuse_update_delete before update or delete on billing.admin_changes
  for each row execute function billing.refuse_change();
create trigger refuse_truncate before truncate on billing.admin_changes
  for each statement execute function billing.refuse_change();

-- The one way to pause a feature or set its number a day. Null: leave it as it is.
-- Not a definer, granted to no one: only the owner of the database runs it.
create function billing.set_feature(feature text, reason text, paused boolean default null,
                                    day_limit integer default null)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  why text := btrim(set_feature.reason, E' \t\r\n');
  old billing.features;
  new_paused boolean;
  new_limit integer;
begin
  -- Checked here, not only by the table: a failed table check prints the row, the reason too.
  if why is null or char_length(why) not between 3 and 500 then
    raise exception 'the reason needs 3 to 500 characters' using errcode = '22023';
  end if;
  if set_feature.paused is null and set_feature.day_limit is null then
    raise exception 'nothing to change' using errcode = '22023';
  end if;
  if set_feature.day_limit < 1 then
    raise exception 'the number a day must be 1 or more' using errcode = '22023';
  end if;

  -- Two at once go one after the other, so `before` is always true.
  select * into old from billing.features f where f.key = set_feature.feature for no key update;
  if not found then
    raise exception 'unknown feature' using errcode = '22023';
  end if;
  if set_feature.day_limit is not null and old.kind = 'counts' then
    raise exception 'this feature never stops, so it has no number a day' using errcode = '22023';
  end if;

  new_paused := coalesce(set_feature.paused, old.paused_since is not null);
  new_limit := coalesce(set_feature.day_limit, old.day_limit);
  if new_paused = (old.paused_since is not null) and new_limit is not distinct from old.day_limit then
    return jsonb_build_object('changed', false, 'paused', new_paused, 'day_limit', new_limit);
  end if;

  update billing.features f
     set paused_since = case when new_paused then coalesce(old.paused_since, now()) end,
         day_limit = new_limit
   where f.key = old.key;
  insert into billing.admin_changes (changed_by, what, before, after, reason)
  values (platform.current_user_id(), 'feature.' || old.key,
          jsonb_build_object('paused', old.paused_since is not null, 'day_limit', old.day_limit),
          jsonb_build_object('paused', new_paused, 'day_limit', new_limit),
          why);
  return jsonb_build_object('changed', true, 'paused', new_paused, 'day_limit', new_limit);
end
$$;
revoke execute on function billing.refuse_change(), billing.set_feature(text, text, boolean, integer)
  from public, anon, authenticated, service_role, jovi_api;

-- As before (B678), plus one event the first time a day refuses. Same signature: the grants stay.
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

  update billing.usage_keys k
     set answer = result, units = take_at.units, calls = 1, counted_at = take_at.at,
         given_back = false
   where k.business_id = take_at.business and k.feature = take_at.feature and k.key = take_at.key;
  return jsonb_build_object('outcome', result);
end
$$;
