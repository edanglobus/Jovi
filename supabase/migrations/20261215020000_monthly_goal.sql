-- B159: a tech's personal monthly goal, one standing amount per tech per business, read in
-- analytics.month_numbers (my_month.goal_cents). Spec: agent-os/specs/2026-12-15-0110-monthly-goal

create table analytics.monthly_goals (
  id uuid primary key default gen_random_uuid(),
  -- restrict: business data is never lost by a delete upstream (audit-and-delete.md).
  business_id uuid not null references identity.businesses (id) on delete restrict,
  user_id uuid not null references identity.users (id) on delete restrict,
  -- 1 cent to $1,000,000 (MAX_MONTHLY_GOAL_CENTS in @jovi/shared). Money is bigint cents.
  goal_cents bigint not null check (goal_cents between 1 and 100000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint monthly_goals_one unique (business_id, user_id)
);
-- The unique key starts with business_id; this one serves user_id (the FK and per-person reads).
create index monthly_goals_user on analytics.monthly_goals (user_id);
create trigger set_updated_at before update on analytics.monthly_goals
  for each row execute function platform.set_updated_at();

create trigger audit after insert or update or delete on analytics.monthly_goals
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('analytics.monthly_goals', 'id', false),
  ('analytics.monthly_goals', 'business_id', false),
  ('analytics.monthly_goals', 'user_id', false),
  ('analytics.monthly_goals', 'goal_cents', false),
  ('analytics.monthly_goals', 'created_at', false),
  ('analytics.monthly_goals', 'updated_at', false);

alter table analytics.monthly_goals enable row level security;
grant usage on schema analytics to authenticated, service_role;
alter default privileges in schema analytics revoke execute on functions from public;
grant select on analytics.monthly_goals to authenticated;
grant select, insert, update, delete on analytics.monthly_goals to service_role;
-- A person reads only their own goal, in businesses they are still active in.
create policy monthly_goals_read on analytics.monthly_goals for select to authenticated
  using (user_id = (select auth.uid())
         and business_id = any ((select platform.my_business_ids())::uuid[]));

-- Sets the caller's goal in one business (upsert). Answers {outcome}: ok {goal_cents} | not_found.
-- A goal out of range fails the table check (23514).
create function analytics.set_monthly_goal(business uuid, goal_cents bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(set_monthly_goal.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  insert into analytics.monthly_goals (business_id, user_id, goal_cents)
  values (set_monthly_goal.business, auth.uid(), set_monthly_goal.goal_cents)
  on conflict on constraint monthly_goals_one
    do update set goal_cents = excluded.goal_cents;
  return jsonb_build_object('outcome', 'ok', 'goal_cents', set_monthly_goal.goal_cents);
end
$$;

revoke execute on function analytics.set_monthly_goal(uuid, bigint)
  from public, anon, authenticated, service_role;
grant execute on function analytics.set_monthly_goal(uuid, bigint) to jovi_api;

-- Same checks and answer as B144 (20261215003000_my_month.sql), plus my_month.goal_cents.
create or replace function analytics.month_numbers(business uuid, month text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text;
  first_day date;
  tech uuid;
begin
  -- coalesce: a null business makes the test null, and null must refuse, not skip the check.
  if not coalesce(month_numbers.business = any (platform.my_business_ids()), false) then
    raise exception 'only a member of the business reads its numbers'
      using errcode = 'insufficient_privilege';
  end if;
  if month_numbers.month is not null and month_numbers.month !~ '^(?!0000)\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'month must be yyyy-mm' using errcode = 'invalid_parameter_value';
  end if;
  zone := identity.business_time_zone(month_numbers.business);
  first_day := coalesce(to_date(month_numbers.month, 'YYYY-MM'),
                        date_trunc('month', now() at time zone zone)::date);
  if not platform.can(month_numbers.business, 'analytics.view_all') then
    tech := auth.uid();
  end if;
  return jsonb_build_object(
    'time_zone', zone,
    'month', to_char(first_day, 'YYYY-MM'),
    'scope', case when tech is null then 'business' else 'own' end,
    'current', analytics.numbers_of(month_numbers.business,
                 first_day::timestamp at time zone zone,
                 (first_day + interval '1 month')::timestamp at time zone zone, tech),
    'previous', analytics.numbers_of(month_numbers.business,
                  (first_day - interval '1 month')::timestamp at time zone zone,
                  first_day::timestamp at time zone zone, tech),
    'my_month', case when tech is not null then
                  analytics.my_month_of(month_numbers.business, tech,
                    first_day::timestamp at time zone zone,
                    (first_day + interval '1 month')::timestamp at time zone zone, zone)
                  || jsonb_build_object('goal_cents',
                       (select g.goal_cents from analytics.monthly_goals g
                         where g.business_id = month_numbers.business and g.user_id = tech)) end);
end
$$;
