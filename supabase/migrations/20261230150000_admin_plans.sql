-- The admin page changes a plan and the switches (B848, part 2), reads the switches, and the system
-- reads the admins for the "paused today" email.
-- Spec: agent-os/specs/2026-12-25-2350-paid-features/b848.md

set local lock_timeout = '5s';

-- Door of identity, granted to no one. The first business made, closed or not. Null: none yet.
create function identity.oldest_business() returns uuid
language sql stable security definer set search_path = '' as $$
  select b.id from identity.businesses b order by b.created_at, b.id limit 1
$$;

-- Helpers of the functions below, granted to no one.

-- One event per admin for the email about a change. `business` null: a change for everyone. The outbox
-- needs a business, so the oldest one only carries it; with none at all there is no event.
create function billing.tell_admins(change uuid, business uuid, at timestamptz) returns void
language plpgsql set search_path = '' as $$
declare
  carrier uuid := coalesce(tell_admins.business, identity.oldest_business());
begin
  insert into platform.outbox (business_id, name, payload, occurred_at)
  select carrier, 'AdminChangeSaved',
         jsonb_build_object('changeId', tell_admins.change, 'adminId', a.id), tell_admins.at
    from platform.admin_ids() a (id)
   where carrier is not null;
end
$$;

-- As before (B681); its events now go through tell_admins, so `business` may be null.
create or replace function billing.save_admin_change(business uuid, what text, before jsonb, after jsonb,
                                                     why text, at timestamptz)
returns void
language plpgsql set search_path = '' as $$
declare
  change uuid;
begin
  insert into billing.admin_changes (changed_at, changed_by, business_id, what, before, after, reason)
  values (save_admin_change.at, auth.uid(), save_admin_change.business, save_admin_change.what,
          save_admin_change.before, save_admin_change.after, save_admin_change.why)
  returning id into change;
  perform billing.tell_admins(change, save_admin_change.business, save_admin_change.at);
end
$$;

-- As before (B679), plus `change` in a changed answer, the id of its history row, and the time of
-- that row is after the lock, so the history is in the order of the writes. No event: by hand is us.
create or replace function billing.set_feature(feature text, reason text, paused boolean default null,
                                               day_limit integer default null)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  why text := btrim(set_feature.reason, E' \t\r\n');
  old billing.features;
  new_paused boolean;
  new_limit integer;
  at timestamptz;
  change uuid;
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
  at := clock_timestamp();
  if set_feature.day_limit is not null and old.kind = 'counts' then
    raise exception 'this feature never stops, so it has no number a day' using errcode = '22023';
  end if;

  new_paused := coalesce(set_feature.paused, old.paused_since is not null);
  new_limit := coalesce(set_feature.day_limit, old.day_limit);
  if new_paused = (old.paused_since is not null) and new_limit is not distinct from old.day_limit then
    return jsonb_build_object('changed', false, 'paused', new_paused, 'day_limit', new_limit);
  end if;

  update billing.features f
     set paused_since = case when new_paused then coalesce(old.paused_since, at) end,
         day_limit = new_limit
   where f.key = old.key;
  insert into billing.admin_changes (changed_at, changed_by, what, before, after, reason)
  values (at, platform.current_user_id(), 'feature.' || old.key,
          jsonb_build_object('paused', old.paused_since is not null, 'day_limit', old.day_limit),
          jsonb_build_object('paused', new_paused, 'day_limit', new_limit),
          why)
  returning id into change;
  return jsonb_build_object('changed', true, 'paused', new_paused, 'day_limit', new_limit,
                            'change', change);
end
$$;

-- A plan as the history keeps it. A feature it has no line for is left out. Null: no such plan.
create function billing.plan_value(plan text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
           'name', p.name, 'visible', p.visible, 'price_cents', p.price_cents,
           'features', (select coalesce(jsonb_agg(jsonb_build_object(
                                 'key', l.feature, 'on', l.is_on, 'month_limit', l.month_limit)
                               order by l.feature), '[]'::jsonb)
                          from billing.plan_features l where l.plan = p.key))
    from billing.plans p where p.key = plan_value.plan
$$;

-- Is the plan as `asked`, for the features it names? `no_line_is_off`: what the admin saw as off may
-- have no line.
create function billing.plan_is(saved jsonb, asked jsonb, no_line_is_off boolean) returns boolean
language sql immutable set search_path = '' as $$
  select (saved - 'features') is not distinct from (asked - 'features')
     and not exists (
       select 1
         from jsonb_array_elements(asked -> 'features') a (line)
         left join jsonb_array_elements(saved -> 'features') s (line) on s.line -> 'key' = a.line -> 'key'
        where a.line is distinct from
              case when s.line is null and no_line_is_off
                then jsonb_build_object('key', a.line -> 'key', 'on', false, 'month_limit', null)
                else s.line end)
$$;

-- For the API. Each checks the caller with platform.check_admin first. Every refusal of a write is an
-- outcome, so no error prints a row.

-- Changes a plan for every business on it, at once. `wish` and `seen` are {name, visible, price_cents,
-- features: [{key, on, month_limit}]}. A feature `wish` does not name keeps its line.
create function billing.admin_set_plan(session_id uuid, plan text, wish jsonb, reason text, seen jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  why text;
  old jsonb;
  counted text;
  at timestamptz;
begin
  perform platform.check_admin(admin_set_plan.session_id);
  why := billing.admin_reason(admin_set_plan.reason);
  -- The API checks these too, with words for a person.
  if (char_length(wish ->> 'name') between 1 and 40
      and jsonb_typeof(wish -> 'visible') = 'boolean'
      and wish ? 'price_cents'
      and coalesce((wish ->> 'price_cents')::numeric, 0) between 0 and 1000000
      and jsonb_typeof(wish -> 'features') = 'array') is not true
     or exists (
       select 1
         from jsonb_array_elements(wish -> 'features') w (line)
         left join billing.features f on f.key = w.line ->> 'key'
        where f.key is null or jsonb_typeof(w.line -> 'on') is distinct from 'boolean'
           or (w.line ->> 'month_limit')::numeric not between 1 and 1000000
           or (w.line ->> 'month_limit' is not null and not (w.line ->> 'on')::boolean))
     or (select count(*) <> count(distinct w.line ->> 'key')
           from jsonb_array_elements(wish -> 'features') w (line)) then
    raise exception 'plan not valid' using errcode = '22023';
  end if;

  -- Moving a business to this plan does not wait for this lock.
  perform 1 from billing.plans p where p.key = admin_set_plan.plan for no key update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- After the wait, so the history is in the order of the writes.
  at := clock_timestamp();
  old := billing.plan_value(admin_set_plan.plan);
  -- Before `seen`: a retry after a lost answer is a success.
  if billing.plan_is(old, wish, false) then
    return jsonb_build_object('outcome', 'saved');
  end if;
  if billing.plan_is(old, seen, true) is not true then
    return jsonb_build_object('outcome', 'changed_since');
  end if;
  select f.key into counted
    from jsonb_array_elements(wish -> 'features') w (line)
    join billing.features f on f.key = w.line ->> 'key'
   where f.kind = 'counts' and w.line ->> 'month_limit' is not null
   order by f.key limit 1;
  if found then
    return jsonb_build_object('outcome', 'no_limit_here', 'feature', counted);
  end if;
  if exists (
    select 1
      from jsonb_array_elements(wish -> 'features') w (line)
      join billing.features f on f.key = w.line ->> 'key'
     where f.kind = 'stops' and (w.line ->> 'on')::boolean and w.line ->> 'month_limit' is null) then
    return jsonb_build_object('outcome', 'limit_needed');
  end if;

  update billing.plans p
     set name = wish ->> 'name', visible = (wish ->> 'visible')::boolean,
         price_cents = (wish ->> 'price_cents')::integer
   where p.key = admin_set_plan.plan;
  insert into billing.plan_features as l (plan, feature, kind, is_on, month_limit)
  select admin_set_plan.plan, f.key, f.kind, (w.line ->> 'on')::boolean,
         (w.line ->> 'month_limit')::integer
    from jsonb_array_elements(wish -> 'features') w (line)
    join billing.features f on f.key = w.line ->> 'key'
   order by f.key
  on conflict (plan, feature) do update
    set is_on = excluded.is_on, month_limit = excluded.month_limit
    where (l.is_on, l.month_limit) is distinct from (excluded.is_on, excluded.month_limit);

  perform billing.save_admin_change(null, 'plan.' || admin_set_plan.plan, old,
    billing.plan_value(admin_set_plan.plan), why, at);
  return jsonb_build_object('outcome', 'saved');
end
$$;

-- The switch of each feature with its number and use of this UTC day. `full_since` only while the
-- number is used up: a higher one makes room again.
create function billing.admin_switches(session_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  this_day date := (now() at time zone 'utc')::date;
begin
  perform platform.check_admin(admin_switches.session_id);
  return jsonb_build_object(
    'new_day_at', (this_day + 1)::timestamp at time zone 'utc',
    'features', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'key', f.key, 'kind', f.kind, 'cost_micros_each', f.cost_micros,
               'paused_since', f.paused_since, 'day_limit', f.day_limit,
               'used_today', coalesce(d.used, 0),
               'full_since', case when d.used >= f.day_limit then d.full_at end)
             order by f.key), '[]'::jsonb)
        from billing.features f
        left join billing.usage_days d on d.feature = f.key and d.day = this_day));
end
$$;

-- Pauses a feature for everyone or turns it back on, and sets its number a day. `seen` is
-- {paused, day_limit}. A number can be changed, never removed.
create function billing.admin_set_switch(session_id uuid, feature text, paused boolean, day_limit integer,
                                         reason text, seen jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  why text;
  saved billing.features;
  old jsonb;
  answer jsonb;
begin
  perform platform.check_admin(admin_set_switch.session_id);
  why := billing.admin_reason(admin_set_switch.reason);
  if admin_set_switch.paused is null or admin_set_switch.day_limit < 1 then
    raise exception 'switch not valid' using errcode = '22023';
  end if;

  select * into saved from billing.features f where f.key = admin_set_switch.feature for no key update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  old := jsonb_build_object('paused', saved.paused_since is not null, 'day_limit', saved.day_limit);
  -- Before `seen`: a retry after a lost answer is a success.
  if old = jsonb_build_object('paused', admin_set_switch.paused, 'day_limit', admin_set_switch.day_limit) then
    return jsonb_build_object('outcome', 'saved');
  end if;
  if old is distinct from admin_set_switch.seen then
    return jsonb_build_object('outcome', 'changed_since');
  end if;
  if saved.kind = 'counts' and admin_set_switch.day_limit is not null then
    return jsonb_build_object('outcome', 'no_limit_here');
  end if;
  if saved.day_limit is not null and admin_set_switch.day_limit is null then
    return jsonb_build_object('outcome', 'day_limit_needed');
  end if;
  -- Only a new one: a higher number set by hand must never block a pause.
  if admin_set_switch.day_limit > 20000 and admin_set_switch.day_limit is distinct from saved.day_limit then
    return jsonb_build_object('outcome', 'day_limit_too_high');
  end if;

  answer := billing.set_feature(admin_set_switch.feature, why, admin_set_switch.paused,
                                admin_set_switch.day_limit);
  perform billing.tell_admins((answer ->> 'change')::uuid, null, clock_timestamp());
  return jsonb_build_object('outcome', 'saved');
end
$$;

-- Everyone who may open the door now, with their login email (null: none), for an email to us. Only
-- the system, right before it sends.
create function billing.admin_emails() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'only the system reads the admin emails' using errcode = 'insufficient_privilege';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'email', identity.admin_login_email(a.id))
                              order by a.id), '[]'::jsonb)
      from platform.admin_ids() a (id));
end
$$;

revoke execute on function
  identity.oldest_business(), billing.tell_admins(uuid, uuid, timestamptz), billing.plan_value(text),
  billing.plan_is(jsonb, jsonb, boolean)
  from public, anon, authenticated, service_role, jovi_api;
revoke execute on function
  billing.admin_set_plan(uuid, text, jsonb, text, jsonb), billing.admin_switches(uuid),
  billing.admin_set_switch(uuid, text, boolean, integer, text, jsonb), billing.admin_emails()
  from public, anon, authenticated, service_role;
grant execute on function
  billing.admin_set_plan(uuid, text, jsonb, text, jsonb), billing.admin_switches(uuid),
  billing.admin_set_switch(uuid, text, boolean, integer, text, jsonb), billing.admin_emails()
  to jovi_api;
