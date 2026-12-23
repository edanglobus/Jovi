-- B471, B488: Continue in setup counts as "checked" even when nothing changed. The business keeps
-- when; who did it is in the audit log.
-- Spec: agent-os/specs/2026-12-23-0043-trade-packs

-- Adding the column takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

alter table analytics.get_started add column setup_confirmed_at timestamptz;
insert into audit.columns (table_name, column_name, personal) values
  ('analytics.get_started', 'setup_confirmed_at', false);

-- As 20261222132910, plus: job_types_and_split is also done once setup is confirmed.
-- create or replace keeps the grants (jovi_api only).
create or replace function analytics.get_started(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  people jsonb;
  work jsonb;
  money jsonb;
  done boolean[];
  hidden boolean;
  confirmed boolean;
  done_count integer;
begin
  if not coalesce(get_started.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(get_started.business, 'business.manage') then
    raise exception 'only someone who manages the business reads get started'
      using errcode = 'insufficient_privilege';
  end if;

  people := identity.get_started_signals(get_started.business);
  work := jobs.get_started_signals(get_started.business);
  money := ledger.get_started_signals(get_started.business);
  confirmed := exists (select 1 from analytics.get_started g
                        where g.business_id = get_started.business
                          and g.setup_confirmed_at is not null and g.deleted_at is null);
  -- Same order as getStartedStepKeys in @jovi/shared.
  done := array[
    (people ->> 'split_saved')::boolean or (work ->> 'job_types_saved')::boolean or confirmed,
    (people ->> 'invite_tech')::boolean,
    (work ->> 'create_job')::boolean,
    (work ->> 'close_job')::boolean,
    (money ->> 'settle_up')::boolean];
  done_count := cardinality(array_remove(done, false));
  hidden := exists (select 1 from analytics.get_started g
                     where g.business_id = get_started.business
                       and g.hidden_at is not null and g.deleted_at is null);

  return jsonb_build_object(
    'outcome', 'ok',
    'steps', (select jsonb_agg(jsonb_build_object('key', k.key, 'done', done[k.n]) order by k.n)
                from unnest(array['job_types_and_split', 'invite_tech', 'create_job', 'close_job',
                                  'settle_up']) with ordinality k(key, n)),
    'done_count', done_count,
    'all_done', done_count = cardinality(done),
    'hidden', hidden,
    'show', not hidden and done_count < cardinality(done));
end
$$;

-- As 20261222132910, but a row can now exist without a hide (setup confirmed first), so a
-- conflict sets the hide when there is none. Hiding again keeps the first time and logs nothing.
create or replace function analytics.hide_get_started(business uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(hide_get_started.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(hide_get_started.business, 'business.manage') then
    raise exception 'only someone who manages the business hides get started'
      using errcode = 'insufficient_privilege';
  end if;
  insert into analytics.get_started as g (business_id, hidden_at, hidden_by)
  values (hide_get_started.business, now(), auth.uid())
  on conflict (business_id) do update
    set hidden_at = excluded.hidden_at, hidden_by = excluded.hidden_by
    where g.hidden_at is null;
  return analytics.get_started(hide_get_started.business);
end
$$;

-- Confirms the business's setup. Confirming again keeps the first time and logs nothing; a hide
-- is left alone. Same answers and errors as analytics.get_started.
create function analytics.confirm_get_started_setup(business uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(confirm_get_started_setup.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(confirm_get_started_setup.business, 'business.manage') then
    raise exception 'only someone who manages the business confirms setup'
      using errcode = 'insufficient_privilege';
  end if;
  insert into analytics.get_started as g (business_id, setup_confirmed_at)
  values (confirm_get_started_setup.business, now())
  on conflict (business_id) do update
    set setup_confirmed_at = excluded.setup_confirmed_at
    where g.setup_confirmed_at is null;
  return analytics.get_started(confirm_get_started_setup.business);
end
$$;

revoke execute on function analytics.confirm_get_started_setup(uuid)
  from public, anon, authenticated, service_role;
grant execute on function analytics.confirm_get_started_setup(uuid) to jovi_api;

-- As 20261213190000, but the first pack stays: a signup sent again with another trade loads nothing
-- and answers the job types the business has. Archived ones count too, so no second pack comes in.
create or replace function jobs.load_trade_pack(business uuid, pack_key text, job_types jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not platform.can(load_trade_pack.business, 'business.manage') then
    -- Same answer for another business and for a member without the action.
    raise exception 'only someone who manages the business can load a trade pack'
      using errcode = 'insufficient_privilege';
  end if;

  -- One load at a time per business, so two packs at once can't both see none.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('jobs.load_trade_pack:' || load_trade_pack.business, 0));

  insert into jobs.job_types (business_id, key, name, icon, duration_minutes, price_min_cents,
                              price_max_cents, fields, sort, trade_pack)
  select load_trade_pack.business, t ->> 'key', t ->> 'name', t ->> 'icon',
         (t ->> 'duration_minutes')::smallint, (t ->> 'price_min_cents')::integer,
         (t ->> 'price_max_cents')::integer, coalesce(t -> 'fields', '[]'), (e.ord - 1)::smallint,
         load_trade_pack.pack_key
    from jsonb_array_elements(load_trade_pack.job_types) with ordinality as e(t, ord)
   where not exists (select 1 from jobs.job_types other
                      where other.business_id = load_trade_pack.business
                        and other.trade_pack <> load_trade_pack.pack_key)
  on conflict (business_id, key) where deleted_at is null do nothing;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', jt.id, 'key', jt.key, 'name', jt.name, 'icon', jt.icon,
             'duration_minutes', jt.duration_minutes, 'price_min_cents', jt.price_min_cents,
             'price_max_cents', jt.price_max_cents, 'fields', jt.fields) order by jt.sort, jt.key), '[]')
      from jobs.job_types jt
     where jt.business_id = load_trade_pack.business and jt.deleted_at is null);
end
$$;
