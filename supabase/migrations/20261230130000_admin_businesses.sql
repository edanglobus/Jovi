-- The admin page's businesses (B681, part 1): read them with their use and cost, change the plan or a
-- feature of one, read the history, and one event per admin for the email of each change.
-- Spec: agent-os/specs/2026-12-25-2350-paid-features/b681.md

set local lock_timeout = '5s';

-- Doors of the other modules, granted to no one. Only the functions below use them.

-- Open businesses and the owner longest in each (order as platform.email_cap_owner). `owner_id` null:
-- nobody owns it. Its name and email are null once that person is erased.
create function identity.admin_businesses(only_one uuid default null)
returns table (id uuid, name text, created_at timestamptz, owner_id uuid, owner_name text, owner_email text)
language sql stable security definer set search_path = '' as $$
  select b.id, b.name, b.created_at, o.user_id, u.name, l.email
    from identity.businesses b
    left join lateral (
      select m.user_id
        from identity.memberships m
        join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
       where m.business_id = b.id and r.key = 'owner' and m.active and m.deleted_at is null
       order by m.created_at, m.id
       limit 1) o on true
    left join identity.users u on u.id = o.user_id and u.deleted_at is null
    left join identity.user_logins l on l.user_id = u.id
   where b.deleted_at is null
     and (admin_businesses.only_one is null or b.id = admin_businesses.only_one)
$$;

-- Not user_login_of: an admin with no business has no identity.users row.
create function identity.admin_login_email(person uuid) returns text
language sql stable security definer set search_path = '' as $$
  select l.email from identity.user_logins l where l.user_id = admin_login_email.person
$$;

-- Everyone who may open the door now: the rule of platform.is_admin, for all admins.
-- plpgsql: a missing column of Auth's own tables fails the call, not the migration.
create function platform.admin_ids() returns setof uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  return query
    select a.user_id
      from platform.admins a join auth.users l on l.id = a.user_id
     where (l.banned_until is null or l.banned_until <= now())
       and not identity.is_deleted_account(a.user_id);
end
$$;

-- Helpers of the functions below, granted to no one.

-- A feature's own change of one business, live at that time, and what it comes to. No change: `plan`,
-- with the number of the plan.
create function billing.own_feature(business uuid, feature text, at timestamptz) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
           'choice', case when own.id is null then 'plan' when own.is_on then 'on' else 'off' end,
           'month_limit', r.month_limit, 'ends_at', own.ends_at, 'on', r.is_on)
    from billing.rules_of(own_feature.business, own_feature.at) r
    left join billing.business_features own
      on own.business_id = own_feature.business and own.feature = r.feature
     and own.deleted_at is null and (own.ends_at is null or own.ends_at > own_feature.at)
   where r.feature = own_feature.feature
$$;

-- The same wish or change, compared by value: a time to the millisecond, as the API gives it. With
-- `plan` nothing else counts: the number is the plan's.
create function billing.same_own_feature(a jsonb, b jsonb) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(a ->> 'choice' = b ->> 'choice', false)
     and (a ->> 'choice' = 'plan'
          or ((a ->> 'month_limit')::integer is not distinct from (b ->> 'month_limit')::integer
              and date_trunc('milliseconds', (a ->> 'ends_at')::timestamptz)
                  is not distinct from date_trunc('milliseconds', (b ->> 'ends_at')::timestamptz)))
$$;

-- Checked here, not only by the table: a failed table check prints the row, the reason too (B679).
create function billing.admin_reason(reason text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  why text := btrim(admin_reason.reason, E' \t\r\n');
begin
  if why is null or char_length(why) not between 3 and 500 then
    raise exception 'the reason needs 3 to 500 characters' using errcode = '22023';
  end if;
  return why;
end
$$;

-- The history row of one write, and one event for each admin's email. In the caller's transaction.
create function billing.save_admin_change(business uuid, what text, before jsonb, after jsonb, why text,
                                          at timestamptz)
returns void
language plpgsql set search_path = '' as $$
declare
  change uuid;
begin
  insert into billing.admin_changes (changed_at, changed_by, business_id, what, before, after, reason)
  values (save_admin_change.at, auth.uid(), save_admin_change.business, save_admin_change.what,
          save_admin_change.before, save_admin_change.after, save_admin_change.why)
  returning id into change;
  insert into platform.outbox (business_id, name, payload, occurred_at)
  select save_admin_change.business, 'AdminChangeSaved',
         jsonb_build_object('changeId', change, 'adminId', a.id), save_admin_change.at
    from platform.admin_ids() a (id);
end
$$;

-- For the API. Each checks the caller with platform.check_admin first.

-- A page of open businesses, the highest cost of this UTC month first, and the totals of all of them.
create function billing.admin_businesses(session_id uuid, q text, after_cost bigint, after_id uuid,
                                         max integer)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  this_month date := date_trunc('month', now() at time zone 'utc')::date;
  pattern text := platform.like_contains(admin_businesses.q);
begin
  perform platform.check_admin(admin_businesses.session_id);
  return (
    with lines as materialized (
      select b.id, b.name, r.feature, r.is_on, r.month_limit, coalesce(u.used, 0) as used,
             coalesce(u.used, 0)::bigint * f.cost_micros as cost,
             -- 80%: the share of the owner's own notice (shape.md).
             f.kind = 'stops' and r.is_on and coalesce(u.used, 0)::bigint * 5 >= r.month_limit::bigint * 4
               as is_near
        from identity.admin_businesses() b
        cross join lateral billing.rules_of(b.id, now()) r
        join billing.features f on f.key = r.feature
        left join billing.usage u
          on u.business_id = b.id and u.feature = r.feature and u.month = this_month
    ), costs as (
      select l.id, sum(l.cost)::bigint as cost,
             jsonb_agg(jsonb_build_object('key', l.feature, 'is_on', l.is_on,
                                          'month_limit', l.month_limit, 'used', l.used)
                       order by l.feature) as features
        from lines l group by l.id
    ), near as (
      select l.id, l.name, row_number() over (order by l.name, l.id) as place
        from lines l where l.is_near group by l.id, l.name
    ), page as (
      select b.*, c.cost, c.features, p.key as plan, p.name as plan_name
        from identity.admin_businesses() b
        join costs c on c.id = b.id
        join billing.business_plans bp on bp.business_id = b.id
        join billing.plans p on p.key = bp.plan
       where (admin_businesses.q is null or b.name ilike pattern or b.owner_email ilike pattern)
         and (admin_businesses.after_id is null or c.cost < admin_businesses.after_cost
              or (c.cost = admin_businesses.after_cost and b.id > admin_businesses.after_id))
       order by c.cost desc, b.id
       limit least(greatest(admin_businesses.max, 1), 101)
    )
    select jsonb_build_object(
      'items', (select coalesce(jsonb_agg(jsonb_build_object(
                         'id', g.id, 'name', g.name, 'created_at', g.created_at,
                         'owner', case when g.owner_id is not null then
                           jsonb_build_object('name', g.owner_name, 'email', g.owner_email) end,
                         'plan', jsonb_build_object('key', g.plan, 'name', g.plan_name),
                         'cost_micros', g.cost, 'features', g.features)
                       order by g.cost desc, g.id), '[]'::jsonb) from page g),
      'new_month_at', (this_month + interval '1 month') at time zone 'utc',
      'totals', jsonb_build_object(
        'cost_micros', (select coalesce(sum(c.cost), 0) from costs c),
        'features', (select jsonb_agg(jsonb_build_object('key', t.key, 'used', t.used,
                                                         'businesses_on', t.businesses_on) order by t.key)
                       from (select f.key, coalesce(sum(l.used), 0) as used,
                                    count(*) filter (where l.is_on) as businesses_on
                               from billing.features f left join lines l on l.feature = f.key
                              group by f.key) t),
        'near_limit', (select jsonb_build_object('count', count(*),
                                'names', coalesce(jsonb_agg(n.name order by n.place)
                                                    filter (where n.place <= 3), '[]'::jsonb))
                         from near n))));
end
$$;

-- One open business: its owner, plan, and each feature with what it comes to. Null: closed or unknown.
create function billing.admin_business(session_id uuid, business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  this_month date := date_trunc('month', now() at time zone 'utc')::date;
begin
  perform platform.check_admin(admin_business.session_id);
  return (
    select jsonb_build_object(
             'id', b.id, 'name', b.name, 'created_at', b.created_at,
             'owner', case when b.owner_id is not null then
               jsonb_build_object('name', b.owner_name, 'email', b.owner_email) end,
             'plan', jsonb_build_object('key', p.key, 'name', p.name),
             'new_month_at', (this_month + interval '1 month') at time zone 'utc',
             'cost_micros', lines.cost, 'features', lines.features)
      from identity.admin_businesses(admin_business.business) b
      join billing.business_plans bp on bp.business_id = b.id
      join billing.plans p on p.key = bp.plan
      cross join lateral (
        select sum(coalesce(u.used, 0)::bigint * f.cost_micros)::bigint as cost,
               jsonb_agg(jsonb_build_object(
                 'key', f.key, 'kind', f.kind, 'is_on', (own.now ->> 'on')::boolean,
                 'choice', own.now ->> 'choice',
                 -- With `plan` the number is the plan's, which is beside it.
                 'month_limit', case when own.now ->> 'choice' <> 'plan' then own.now -> 'month_limit' end,
                 'ends_at', own.now -> 'ends_at',
                 'plan', jsonb_build_object('is_on', coalesce(line.is_on, false),
                                            'month_limit', line.month_limit,
                                            'is_set', line.plan is not null),
                 'used', coalesce(u.used, 0),
                 'cost_micros', coalesce(u.used, 0)::bigint * f.cost_micros,
                 'cost_micros_each', f.cost_micros, 'paused_since', f.paused_since)
                 order by f.key) as features
          from billing.features f
          cross join lateral billing.own_feature(b.id, f.key, now()) own (now)
          left join billing.plan_features line on line.plan = p.key and line.feature = f.key
          left join billing.usage u
            on u.business_id = b.id and u.feature = f.key and u.month = this_month) lines);
end
$$;

-- Every plan, hidden ones too, with a line for each feature. `is_set` false: the plan says nothing.
create function billing.admin_plans(session_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform platform.check_admin(admin_plans.session_id);
  return (
    with used_by as (
      select bp.plan, count(*) as businesses
        from identity.admin_businesses() b join billing.business_plans bp on bp.business_id = b.id
       group by bp.plan
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'key', p.key, 'name', p.name, 'visible', p.visible, 'price_cents', p.price_cents,
             'businesses', coalesce(n.businesses, 0),
             'features', (select jsonb_agg(jsonb_build_object(
                                   'key', f.key, 'kind', f.kind, 'is_on', coalesce(line.is_on, false),
                                   'month_limit', line.month_limit, 'is_set', line.plan is not null)
                                 order by f.key)
                            from billing.features f
                            left join billing.plan_features line
                              on line.plan = p.key and line.feature = f.key))
             order by p.position), '[]'::jsonb)
      from billing.plans p left join used_by n on n.plan = p.key);
end
$$;

-- The history, newest first. A closed business keeps its name here; an erased admin only an id.
create function billing.admin_changes_page(session_id uuid, business uuid, before_at timestamptz,
                                           before_id uuid, max integer)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform platform.check_admin(admin_changes_page.session_id);
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', c.id, 'at', c.changed_at,
             'by', case when c.changed_by is not null then
               jsonb_build_object('id', c.changed_by, 'email', identity.admin_login_email(c.changed_by)) end,
             'business', case when c.business_id is not null then
               jsonb_build_object('id', c.business_id, 'name', identity.business_name(c.business_id)) end,
             'reason', c.reason, 'what', c.what, 'before', c.before, 'after', c.after)
             order by c.changed_at desc, c.id desc), '[]'::jsonb)
      from (select h.* from billing.admin_changes h
             where (admin_changes_page.business is null or h.business_id = admin_changes_page.business)
               and (admin_changes_page.before_id is null
                    or (h.changed_at, h.id) < (admin_changes_page.before_at, admin_changes_page.before_id))
             order by h.changed_at desc, h.id desc
             limit least(greatest(admin_changes_page.max, 1), 101)) c);
end
$$;

-- Both writes lock the business's row in business_plans first, and only that one: each business has
-- it, also when the feature has no row yet. Every refusal is an outcome, so no error prints a row.

-- Moves a business to another plan. Its own changes of a feature stay.
create function billing.admin_set_business_plan(session_id uuid, business uuid, plan text, reason text,
                                                seen text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  why text;
  old text;
  at timestamptz;
begin
  perform platform.check_admin(admin_set_business_plan.session_id);
  why := billing.admin_reason(admin_set_business_plan.reason);

  select p.plan into old from billing.business_plans p
   where p.business_id = admin_set_business_plan.business for no key update;
  -- After the wait, so the history is in the order of the writes.
  at := clock_timestamp();
  if not exists (select 1 from identity.admin_businesses(admin_set_business_plan.business)) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Before `seen`: a retry after a lost answer is a success.
  if old = admin_set_business_plan.plan then
    return jsonb_build_object('outcome', 'saved');
  end if;
  if old is distinct from admin_set_business_plan.seen then
    return jsonb_build_object('outcome', 'changed_since');
  end if;
  if not exists (select 1 from billing.plans p where p.key = admin_set_business_plan.plan) then
    return jsonb_build_object('outcome', 'unknown_plan');
  end if;

  update billing.business_plans p set plan = admin_set_business_plan.plan
   where p.business_id = admin_set_business_plan.business;
  perform billing.save_admin_change(admin_set_business_plan.business, 'business.plan',
    jsonb_build_object('plan', old), jsonb_build_object('plan', admin_set_business_plan.plan), why, at);
  return jsonb_build_object('outcome', 'saved');
end
$$;

-- Turns a feature on or off for one business until `ends_at` (null: no end), or back to its plan.
-- `seen` is {choice, month_limit, ends_at} as admin_business answered it.
create function billing.admin_set_business_feature(session_id uuid, business uuid, feature text,
                                                   choice text, month_limit integer, ends_at timestamptz,
                                                   reason text, seen jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  why text;
  wish jsonb := jsonb_build_object('choice', admin_set_business_feature.choice,
                                   'month_limit', admin_set_business_feature.month_limit,
                                   'ends_at', admin_set_business_feature.ends_at);
  is_on boolean := admin_set_business_feature.choice = 'on';
  feature_kind text;
  old jsonb;
  at timestamptz;
begin
  perform platform.check_admin(admin_set_business_feature.session_id);
  why := billing.admin_reason(admin_set_business_feature.reason);
  -- The API checks these too, with words for a person.
  if (admin_set_business_feature.choice in ('plan', 'on', 'off')) is not true
     or admin_set_business_feature.month_limit not between 1 and 1000000
     or (not is_on and admin_set_business_feature.month_limit is not null)
     or (admin_set_business_feature.choice = 'plan' and admin_set_business_feature.ends_at is not null) then
    raise exception 'choice, limit or end not valid' using errcode = '22023';
  end if;
  select f.kind into feature_kind from billing.features f where f.key = admin_set_business_feature.feature;
  if not found then
    raise exception 'unknown feature' using errcode = '22023';
  end if;

  perform 1 from billing.business_plans p
    where p.business_id = admin_set_business_feature.business for no key update;
  -- After the wait: a change may have ended meanwhile, and the history is in the order of the writes.
  at := clock_timestamp();
  if not exists (select 1 from identity.admin_businesses(admin_set_business_feature.business)) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  old := billing.own_feature(admin_set_business_feature.business, admin_set_business_feature.feature, at);
  -- Before `seen`: a retry after a lost answer is a success.
  if billing.same_own_feature(old, wish) then
    return jsonb_build_object('outcome', 'saved');
  end if;
  if not billing.same_own_feature(old, admin_set_business_feature.seen) then
    return jsonb_build_object('outcome', 'changed_since');
  end if;
  if feature_kind = 'stops' and is_on and admin_set_business_feature.month_limit is null then
    return jsonb_build_object('outcome', 'limit_needed');
  end if;
  if feature_kind = 'counts' and admin_set_business_feature.month_limit is not null then
    return jsonb_build_object('outcome', 'no_limit_here');
  end if;

  -- Closed, not deleted: back to the plan, or an ended one that makes room for the new one.
  update billing.business_features own set deleted_at = at
   where own.business_id = admin_set_business_feature.business
     and own.feature = admin_set_business_feature.feature and own.deleted_at is null
     and (admin_set_business_feature.choice = 'plan' or own.ends_at <= at);
  if admin_set_business_feature.choice <> 'plan' then
    insert into billing.business_features as own (business_id, feature, kind, is_on, month_limit, ends_at)
    values (admin_set_business_feature.business, admin_set_business_feature.feature, feature_kind, is_on,
            admin_set_business_feature.month_limit, admin_set_business_feature.ends_at)
    on conflict (business_id, feature) where deleted_at is null do update
      set is_on = excluded.is_on, month_limit = excluded.month_limit, ends_at = excluded.ends_at;
  end if;

  perform billing.save_admin_change(
    admin_set_business_feature.business, 'business_feature.' || admin_set_business_feature.feature, old,
    billing.own_feature(admin_set_business_feature.business, admin_set_business_feature.feature, at),
    why, at);
  return jsonb_build_object('outcome', 'saved');
end
$$;

-- The address and the facts of one admin's email about a change, never its reason. Null: no such
-- change, or that person may not open the door any more. Only the system, right before it sends.
create function billing.admin_change_email(change uuid, admin uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'only the system reads an admin email' using errcode = 'insufficient_privilege';
  end if;
  return (
    select jsonb_build_object(
             'email', identity.admin_login_email(admin_change_email.admin),
             'by', identity.admin_login_email(c.changed_by), 'at', c.changed_at,
             'business', identity.business_name(c.business_id),
             'what', c.what, 'before', c.before, 'after', c.after)
      from billing.admin_changes c
     where c.id = admin_change_email.change
       and admin_change_email.admin in (select a.id from platform.admin_ids() a (id)));
end
$$;

revoke execute on function
  identity.admin_businesses(uuid), identity.admin_login_email(uuid), platform.admin_ids(),
  billing.own_feature(uuid, text, timestamptz), billing.same_own_feature(jsonb, jsonb),
  billing.admin_reason(text), billing.save_admin_change(uuid, text, jsonb, jsonb, text, timestamptz)
  from public, anon, authenticated, service_role, jovi_api;
revoke execute on function
  billing.admin_businesses(uuid, text, bigint, uuid, integer), billing.admin_business(uuid, uuid),
  billing.admin_plans(uuid), billing.admin_changes_page(uuid, uuid, timestamptz, uuid, integer),
  billing.admin_set_business_plan(uuid, uuid, text, text, text),
  billing.admin_set_business_feature(uuid, uuid, text, text, integer, timestamptz, text, jsonb),
  billing.admin_change_email(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  billing.admin_businesses(uuid, text, bigint, uuid, integer), billing.admin_business(uuid, uuid),
  billing.admin_plans(uuid), billing.admin_changes_page(uuid, uuid, timestamptz, uuid, integer),
  billing.admin_set_business_plan(uuid, uuid, text, text, text),
  billing.admin_set_business_feature(uuid, uuid, text, text, integer, timestamptz, text, jsonb),
  billing.admin_change_email(uuid, uuid)
  to jovi_api;
