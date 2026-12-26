-- B677: paid features. The plans, what each has, what a business has and what it used are rows.
-- Tables, first data and every business on a plan. The check is in the next migration.
-- Spec: agent-os/specs/2026-12-25-2350-paid-features/b677.md

-- The trigger on identity.businesses waits for running writes: fail instead of blocking the app.
set local lock_timeout = '5s';

create schema billing;
grant usage on schema billing to jovi_api;
alter default privileges in schema billing revoke execute on functions from public;

create table billing.features (
  key text primary key check (key ~ '^[a-z][a-z_]{0,39}$'),
  -- stops: at the limit the feature stops. counts: it is only counted.
  kind text not null check (kind in ('stops', 'counts')),
  -- What one use costs us, in millionths of a dollar: it is often under a cent.
  cost_micros integer not null check (cost_micros >= 0),
  -- All businesses together, a UTC day. Null: no limit.
  day_limit integer check (day_limit > 0),
  -- How many calls one key covers. Null: all of them.
  calls_per_unit integer check (calls_per_unit > 0),
  paused_since timestamptz,
  updated_at timestamptz not null default now(),
  -- For the keys below, which repeat the kind.
  constraint features_key_kind unique (key, kind)
);

create table billing.plans (
  key text primary key check (key ~ '^[a-z][a-z_]{0,39}$'),
  name text not null check (char_length(name) between 1 and 40),
  visible boolean not null default false,
  position smallint not null unique,
  -- A month. Null: not set.
  price_cents integer check (price_cents >= 0),
  updated_at timestamptz not null default now()
);

create table billing.plan_features (
  plan text not null references billing.plans (key),
  feature text not null,
  -- Repeated so a plain check can refuse "stops with no limit"; the foreign key keeps it true.
  kind text not null,
  is_on boolean not null,
  month_limit integer check (month_limit >= 0),
  updated_at timestamptz not null default now(),
  primary key (plan, feature),
  constraint plan_features_feature foreign key (feature, kind)
    references billing.features (key, kind) on update cascade,
  constraint plan_features_limit_needed
    check (not is_on or kind = 'counts' or month_limit is not null)
);
create index plan_features_feature_kind on billing.plan_features (feature, kind);

-- No deleted_at: a business always has a plan.
create table billing.business_plans (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null unique references identity.businesses (id) on delete restrict,
  plan text not null references billing.plans (key),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index business_plans_plan on billing.business_plans (plan);

-- A change for one business. It replaces the plan's line whole, its limit too.
create table billing.business_features (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id) on delete restrict,
  feature text not null,
  kind text not null,
  is_on boolean not null,
  month_limit integer check (month_limit >= 0),
  -- From then on the plan decides again. Null: no end.
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint business_features_feature foreign key (feature, kind)
    references billing.features (key, kind) on update cascade,
  constraint business_features_limit_needed
    check (not is_on or kind = 'counts' or month_limit is not null)
);
create unique index business_features_one on billing.business_features (business_id, feature)
  where deleted_at is null;
create index business_features_feature_kind on billing.business_features (feature, kind);

-- Counters, written only by the check. No foreign key on `feature`: the check read it before.
create table billing.usage (
  business_id uuid not null references identity.businesses (id) on delete restrict,
  feature text not null,
  -- The first day of a UTC month.
  month date not null check (extract(day from month) = 1),
  used integer not null check (used >= 0),
  primary key (business_id, feature, month)
);

create table billing.usage_days (
  feature text not null,
  day date not null,
  used integer not null check (used >= 0),
  primary key (feature, day)
);

-- What each key was answered, so the same key is counted once. Kept 35 days.
create table billing.usage_keys (
  business_id uuid not null references identity.businesses (id) on delete restrict,
  feature text not null,
  -- An event id, an email id or the app's session token. Never a phone, an email or a name.
  key text not null check (key ~ '^[A-Za-z0-9:_.-]{1,200}$'),
  answer text not null check (answer in ('taken', 'limit_reached', 'paused')),
  units integer not null check (units between 1 and 100),
  calls integer not null check (calls >= 1),
  -- Its UTC month and day are where it was counted.
  counted_at timestamptz not null,
  given_back boolean not null default false,
  primary key (business_id, feature, key)
);
create index usage_keys_counted_at on billing.usage_keys (counted_at);

-- RLS on, no policy, no grant: only the functions of billing touch these tables.
alter table billing.features enable row level security;
alter table billing.plans enable row level security;
alter table billing.plan_features enable row level security;
alter table billing.business_plans enable row level security;
alter table billing.business_features enable row level security;
alter table billing.usage enable row level security;
alter table billing.usage_days enable row level security;
alter table billing.usage_keys enable row level security;
revoke all on all tables in schema billing
  from public, anon, authenticated, service_role, jovi_api;

create trigger set_updated_at before update on billing.features
  for each row execute function platform.set_updated_at();
create trigger set_updated_at before update on billing.plans
  for each row execute function platform.set_updated_at();
create trigger set_updated_at before update on billing.plan_features
  for each row execute function platform.set_updated_at();
create trigger set_updated_at before update on billing.business_plans
  for each row execute function platform.set_updated_at();
create trigger set_updated_at before update on billing.business_features
  for each row execute function platform.set_updated_at();

create trigger audit after insert or update or delete on billing.business_plans
  for each row execute function audit.capture_change();
create trigger audit after insert or update or delete on billing.business_features
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('billing.business_plans', 'id', false),
  ('billing.business_plans', 'business_id', false),
  ('billing.business_plans', 'plan', false),
  ('billing.business_plans', 'created_at', false),
  ('billing.business_plans', 'updated_at', false),
  ('billing.business_features', 'id', false),
  ('billing.business_features', 'business_id', false),
  ('billing.business_features', 'feature', false),
  ('billing.business_features', 'kind', false),
  ('billing.business_features', 'is_on', false),
  ('billing.business_features', 'month_limit', false),
  ('billing.business_features', 'ends_at', false),
  ('billing.business_features', 'created_at', false),
  ('billing.business_features', 'updated_at', false),
  ('billing.business_features', 'deleted_at', false);

insert into billing.features (key, kind, cost_micros, day_limit, calls_per_unit) values
  ('address_search', 'stops', 40000, 2000, 12),
  ('texts', 'stops', 13000, 1000, null),
  ('emails', 'counts', 400, null, null),
  ('photos', 'counts', 0, null, null);
insert into billing.plans (key, name, position) values
  ('early_access', 'Early access', 1),
  ('solo', 'Solo', 2),
  ('team', 'Team', 3),
  ('pro', 'Pro', 4);
insert into billing.plan_features (plan, feature, kind, is_on, month_limit) values
  ('early_access', 'address_search', 'stops', true, 500),
  ('early_access', 'texts', 'stops', false, null),
  ('early_access', 'emails', 'counts', true, null),
  ('early_access', 'photos', 'counts', true, null);

-- Every way to make a business gives it a plan, in the same transaction.
create function billing.start_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into billing.business_plans (business_id, plan) values (new.id, 'early_access')
  on conflict (business_id) do nothing;
  return null;
end
$$;

-- Puts each business with no plan on early_access, closed ones too. Answers how many. Run below
-- for the businesses made before this; a function so that billing_plans.sql can prove it.
create function billing.start_missing_plans() returns integer
language plpgsql set search_path = '' as $$
declare
  started integer;
begin
  insert into billing.business_plans (business_id, plan)
  select b.id, 'early_access' from identity.businesses b
  on conflict (business_id) do nothing;
  get diagnostics started = row_count;
  return started;
end
$$;

revoke execute on all functions in schema billing
  from public, anon, authenticated, service_role, jovi_api;

-- The trigger first: it holds off new businesses until the commit, so none falls between.
create trigger start_plan after insert on identity.businesses
  for each row execute function billing.start_plan();
select billing.start_missing_plans();
