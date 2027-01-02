-- B05 acceptance: business isolation for every business table.
-- Spec: agent-os/specs/2026-12-13-0045-business-isolation
-- Tables are found from the catalog, so a new module's table is checked with no new test code.
-- A new business table only needs fixture rows of business A and B below. identity.users has no
-- business_id (a person can be in many businesses); identity_rls.sql covers it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- Helpers, gone at rollback. Security invoker: they run as the role that calls them.
create schema isolation_test;
grant usage on schema isolation_test to authenticated, anon;

-- Schemas the app owns: everything but Postgres, Supabase's own and this test's.
create function isolation_test.app_schemas() returns setof name
language plpgsql stable as $$
begin
  return query
  select n.nspname from pg_namespace n
   where n.nspname not in ('information_schema', 'auth', 'extensions', 'storage', 'graphql',
                           'graphql_public', 'realtime', 'vault', 'net', 'supabase_functions',
                           'pgsodium', 'pgsodium_masks', 'cron', 'pgbouncer', 'supabase_migrations',
                           '_realtime', '_analytics', 'isolation_test')
     and n.nspname !~ '^pg_';
end
$$;

-- Every table that holds business data: a business_id column, or the businesses table itself.
-- PL/pgSQL so it is never inlined: callers' checks must only see this list.
create function isolation_test.business_tables() returns setof regclass
language plpgsql stable as $$
begin
  return query
  select c.oid::regclass
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where c.relkind in ('r', 'p')
     and n.nspname in (select isolation_test.app_schemas())
     and (exists (select 1 from pg_attribute a
                   where a.attrelid = c.oid and a.attname = 'business_id' and not a.attisdropped)
          or c.oid = 'identity.businesses'::regclass)
   order by 1;
end
$$;

create function isolation_test.business_column(t regclass) returns text
language sql immutable as $$
  select case when t = 'identity.businesses'::regclass then 'id' else 'business_id' end
$$;

-- Rows of each business table the caller sees, by business. A table the caller may not read
-- at all gives one row with null business and count.
create function isolation_test.rows_seen() returns table (tbl text, business uuid, n int)
language plpgsql as $$
declare
  t regclass;
begin
  for t in select isolation_test.business_tables() loop
    begin
      return query execute format(
        'select %L::text, %I, count(*)::int from %s group by 2', t::text,
        isolation_test.business_column(t), t);
    exception when insufficient_privilege then
      return query select t::text, null::uuid, null::int;
    end;
  end loop;
end
$$;

-- Tables where the caller sees a row whose business is not `mine` (null: any row is foreign).
create function isolation_test.foreign_rows_seen(mine uuid) returns text[]
language plpgsql as $$
begin
  return (select coalesce(array_agg(distinct s.tbl order by s.tbl), '{}')
            from isolation_test.rows_seen() s
           where s.n is not null and (mine is null or s.business is distinct from mine));
end
$$;

-- Tries an update and a delete with no WHERE and no column read on every business table, so
-- only the write policies can stop them (reading a column would apply the read policy too).
-- Returns the tables where a write reached more rows than the caller may read, i.e. rows of
-- another business. Changes are kept, so run it last.
create function isolation_test.foreign_writes(mine uuid) returns text[]
language plpgsql as $$
declare
  t regclass;
  col text;
  visible int;
  touched int;
  leaks text[] := '{}';
begin
  for t in select isolation_test.business_tables() loop
    col := isolation_test.business_column(t);
    select coalesce(sum(s.n), 0) into visible from isolation_test.rows_seen() s where s.tbl = t::text;
    begin
      -- Sets the caller's own business: a no-op on their rows, a move on anyone else's.
      execute format('update %s set %I = %L', t, col, mine);
      get diagnostics touched = row_count;
      if touched > visible then leaks := leaks || (t::text || ' update'); end if;
    exception
      when insufficient_privilege then null;
      -- Only another business's row can clash with the caller's own id or keys.
      when unique_violation or foreign_key_violation then leaks := leaks || (t::text || ' update');
    end;
    begin
      execute format('delete from %s', t);
      get diagnostics touched = row_count;
      if touched > visible then leaks := leaks || (t::text || ' delete'); end if;
    exception
      -- The whole delete failed, so nothing was removed. Key checks are off (see the caller),
      -- so a key error can't hide a delete that a policy let through.
      when insufficient_privilege then null;
    end;
  end loop;
  return leaks;
end
$$;

-- True when the table holds a row of the business. Runs as the owner, for fixture checks.
create function isolation_test.has_rows(t regclass, business uuid) returns boolean
language plpgsql as $$
declare
  has_row boolean;
begin
  execute format('select exists (select 1 from %s where %I = $1)', t,
                 isolation_test.business_column(t))
    into has_row using business;
  return has_row;
end
$$;

grant execute on all functions in schema isolation_test to authenticated, anon;

-- Fixtures, written as the database owner. Business A: owner Olive, techs Ann and Al.
-- Business B: owner Bob, tech Ben. Nia is signed in but in no business.
-- Two techs per business, so "tech A can't see tech B" checks can join this suite later.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a0', '+15550000010', now()),
  ('00000000-0000-0000-0000-0000000000a1', '+15550000011', now()),
  ('00000000-0000-0000-0000-0000000000a2', '+15550000012', now()),
  ('00000000-0000-0000-0000-0000000000b0', '+15550000020', now()),
  ('00000000-0000-0000-0000-0000000000b1', '+15550000021', now()),
  ('00000000-0000-0000-0000-0000000000c0', '+15550000030', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000000a0', '+15550000010', 'Olive'),
  ('00000000-0000-0000-0000-0000000000a1', '+15550000011', 'Ann'),
  ('00000000-0000-0000-0000-0000000000a2', '+15550000012', 'Al'),
  ('00000000-0000-0000-0000-0000000000b0', '+15550000020', 'Bob'),
  ('00000000-0000-0000-0000-0000000000b1', '+15550000021', 'Ben'),
  ('00000000-0000-0000-0000-0000000000c0', '+15550000030', 'Nia');
insert into identity.businesses (id, name, phone, time_zone) values
  ('00000000-0000-0000-0000-00000000000a', 'A Locks', '+15551110000', 'America/New_York'),
  ('00000000-0000-0000-0000-00000000000b', 'B Locks', '+15552220000', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000000ad', '00000000-0000-0000-0000-00000000000a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000000ae', '00000000-0000-0000-0000-00000000000a', 'technician', 'Tech'),
  ('00000000-0000-0000-0000-0000000000bd', '00000000-0000-0000-0000-00000000000b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000000be', '00000000-0000-0000-0000-00000000000b', 'technician', 'Tech');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000000a'::uuid, '00000000-0000-0000-0000-0000000000ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000ae', 'job.accept'
  union all
  select '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000be', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-0000000000ad', null),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ae', 35),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000ae', 40),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b0', '00000000-0000-0000-0000-0000000000bd', null),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000be', 35);
insert into jobs.job_types (business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-00000000000a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-00000000000b', 'rekey', 'Rekey', 'key', 60);
insert into identity.invites (business_id, phone, name, tech_percent, token_hash, expires_at, invited_by) values
  ('00000000-0000-0000-0000-00000000000a', '+15550000040', 'Ivy', 35, sha256('a-invite'), now() + interval '7 days', '00000000-0000-0000-0000-0000000000a0'),
  ('00000000-0000-0000-0000-00000000000b', '+15550000040', 'Ivy', 35, sha256('b-invite'), now() + interval '7 days', '00000000-0000-0000-0000-0000000000b0');
insert into customers.customers (business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-00000000000a', '+15550000050', 'Cara', '1 Main St', 1),
  ('00000000-0000-0000-0000-00000000000b', '+15550000050', 'Cara', '1 Main St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select gen_random_uuid(), c.business_id, c.id, t.id, '1 Main St', m.user_id
    from customers.customers c
    join jobs.job_types t on t.business_id = c.business_id
    join identity.memberships m on m.business_id = c.business_id and m.tech_percent is null
   where c.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
-- jobs.board_changes (B122): the jobs above already gave A and B their row through the trigger.
insert into jobs.board_changes (business_id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b')
  on conflict (business_id) do nothing;
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by)
  select j.business_id, j.id, m.user_id, j.created_by
    from jobs.jobs j
    join identity.memberships m on m.business_id = j.business_id
   where m.user_id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1');
-- dispatch.offer_measures (B209): one distance count per offer above; no role reads it, only
-- dispatch.offer_point (definer) writes it.
insert into dispatch.offer_measures (business_id, offer_id, sent_at, hits)
  select o.business_id, o.id, o.sent_at, 1 from dispatch.job_offers o
   where o.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
-- dispatch.hand_backs (B115): one hand-back per tech's job, written as the owner (append-only).
insert into dispatch.hand_backs (business_id, job_id, tech_id, reason, from_status)
  select j.business_id, j.id, m.user_id, 'Flat tire', 'accepted'
    from jobs.jobs j
    join identity.memberships m on m.business_id = j.business_id
   where m.user_id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1');
-- jobs.job_places (B62): a picked place for every job.
insert into jobs.job_places (business_id, job_id, city, postal_code, lat, lng)
  select j.business_id, j.id, 'Brooklyn', '11215', 40.6635, -73.9826 from jobs.jobs j;
-- jobs.picked_places (B226): one remembered pick per owner; no role reads it, only definer
-- functions. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('jobs.picked_places') is not null then
    execute $q$insert into jobs.picked_places (business_id, user_id, place_id, city, postal_code, lat, lng)
               select m.business_id, m.user_id, 'fake-412-7th-ave', 'Brooklyn', '11215', 40.6635, -73.9826
                 from identity.memberships m
                where m.business_id in ('00000000-0000-0000-0000-00000000000a',
                                        '00000000-0000-0000-0000-00000000000b')
                  and m.tech_percent is null$q$;
  end if;
end
$$;
insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by)
  select j.business_id, j.id, 1, 'Cylinder', 1, 3000, 'tech' from jobs.jobs j
   where j.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
insert into ledger.entries (business_id, tech_id, job_id, kind, cents)
  select j.business_id, m.user_id, j.id, 'job', -1000
    from jobs.jobs j
    join identity.memberships m on m.business_id = j.business_id
   where m.user_id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1');
insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count)
  select gen_random_uuid(), e.business_id, e.tech_id, e.cents, 1 from ledger.entries e
   where e.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
insert into ledger.settlement_entries (business_id, settlement_id, entry_id)
  select s.business_id, s.id, e.id from ledger.settlements s
    join ledger.entries e on e.business_id = s.business_id and e.tech_id = s.tech_id
   where s.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
-- ledger.fix_requests (B69): one ask per tech job; only the API reads it, through functions.
insert into ledger.fix_requests (business_id, job_id, tech_id, reason)
  select e.business_id, e.job_id, e.tech_id, 'wrong_price' from ledger.entries e
   where e.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
insert into messaging.notifications (business_id, user_id, category, job_id)
  select m.business_id, m.user_id, 'job_closed', null from identity.memberships m
   where m.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
insert into messaging.settings (business_id, user_id, category, enabled)
  select m.business_id, m.user_id, 'job_stuck', false from identity.memberships m
   where m.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
-- analytics.monthly_goals (B159): one goal per member, the owner's too, so each sees their own row.
insert into analytics.monthly_goals (business_id, user_id, goal_cents)
  select m.business_id, m.user_id, 450000 from identity.memberships m
   where m.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
-- jobs.saved_filters (B153): one set per member, the owner's too, so each sees their own row.
insert into jobs.saved_filters (business_id, user_id, name, filters)
  select m.business_id, m.user_id, 'Done', '{"statuses": ["done"]}' from identity.memberships m
   where m.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
insert into messaging.quiet_hours (business_id, user_id, starts, ends)
  select m.business_id, m.user_id, '22:00', '07:00' from identity.memberships m
   where m.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
-- messaging.email_suppressions (B125): one unsubscribed address per business, read with customer.view.
insert into messaging.email_suppressions (business_id, email_hash) values
  ('00000000-0000-0000-0000-00000000000a', messaging.email_hash('dana@example.com')),
  ('00000000-0000-0000-0000-00000000000b', messaging.email_hash('dana@example.com'));
insert into dispatch.availability (business_id, tech_id, available)
  select m.business_id, m.user_id, false from identity.memberships m
   where m.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
insert into identity.member_notes (business_id, user_id, notes)
  select m.business_id, m.user_id, 'Private' from identity.memberships m
   where m.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
insert into identity.time_off (id, business_id, user_id, first_day, last_day, created_by)
  select gen_random_uuid(), m.business_id, m.user_id, '2027-01-04', '2027-01-08', m.user_id from identity.memberships m
   where m.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
insert into platform.idempotency_keys (business_id, user_id, key, request_hash, answer) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', gen_random_uuid(), repeat('a', 64), '{}'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', gen_random_uuid(), repeat('a', 64), '{}');
-- platform.outbox (B76): one event per business; no role reads it, the API uses definer functions.
insert into platform.outbox (business_id, name, payload, occurred_at) values
  ('00000000-0000-0000-0000-00000000000a', 'OffersSent', '{}', now()),
  ('00000000-0000-0000-0000-00000000000b', 'OffersSent', '{}', now());
-- platform.queue (B172): one queue item per business; no role reads it, the API uses definer functions.
insert into platform.queue (business_id, kind, payload) values
  ('00000000-0000-0000-0000-00000000000a', 'exports.build', '{}'),
  ('00000000-0000-0000-0000-00000000000b', 'exports.build', '{}');
-- analytics.monthly_stats (B177): one summary row per business; no role reads it, only definer
-- functions. Dynamic so a missing table fails its named check below, not the whole file. Closed
-- jobs above may have written a row already, hence on conflict.
do $$
begin
  if to_regclass('analytics.monthly_stats') is not null then
    execute $q$insert into analytics.monthly_stats (business_id, month, tech_id, job_type_id, jobs_done,
                 jobs_canceled, revenue_cents, tech_share_cents, business_share_cents,
                 parts_business_cents, parts_tech_cents)
               select t.business_id, '2026-07-01', null, t.id, 1, 0, 100, 40, 60, 0, 0
                 from jobs.job_types t
                where t.business_id in ('00000000-0000-0000-0000-00000000000a',
                                        '00000000-0000-0000-0000-00000000000b')
               on conflict do nothing$q$;
  end if;
end
$$;
-- platform.erased_customers (B230): one erased customer per business (ids and a time only); no
-- role reads it, only the database owner. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('platform.erased_customers') is not null then
    execute $q$insert into platform.erased_customers (business_id, customer_id, erased_at)
               select c.business_id, c.id, now() from customers.customers c
                where c.business_id in ('00000000-0000-0000-0000-00000000000a',
                                        '00000000-0000-0000-0000-00000000000b')$q$;
  end if;
end
$$;
-- identity.erased_members (B232): one erased member per business (ids and a time only); no
-- role reads it, only the database owner. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('identity.erased_members') is not null then
    execute $q$insert into identity.erased_members (business_id, user_id, erased_at)
               select m.business_id, m.user_id, now() from identity.memberships m
                where m.business_id in ('00000000-0000-0000-0000-00000000000a',
                                        '00000000-0000-0000-0000-00000000000b')
                  and m.user_id in ('00000000-0000-0000-0000-0000000000a1',
                                    '00000000-0000-0000-0000-0000000000b1')$q$;
  end if;
end
$$;
-- identity.outside_techs (B652): one saved person with no login per business; no role reads it, only
-- definer functions. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('identity.outside_techs') is not null then
    execute $q$insert into identity.users (id, has_login) values
                 ('00000000-0000-0000-0000-0000000000a9', false),
                 ('00000000-0000-0000-0000-0000000000b9', false)$q$;
    execute $q$insert into identity.outside_techs (business_id, user_id, name, phone) values
                 ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a9', 'Otis', '+15550000070'),
                 ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b9', 'Otis', '+15550000070')$q$;
  end if;
end
$$;
-- billing (B677): each business got its plan by the trigger; a change, a month count and a key each.
-- Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('billing.business_features') is not null then
    execute $q$insert into billing.business_features (business_id, feature, kind, is_on, month_limit)
                 select id, 'texts', 'stops', true, 5 from identity.businesses
                  where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')$q$;
    execute $q$insert into billing.usage (business_id, feature, month, used)
                 select id, 'texts', '2027-01-01', 1 from identity.businesses
                  where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')$q$;
    execute $q$insert into billing.usage_keys (business_id, feature, key, answer, units, calls, counted_at)
                 select id, 'texts', 'iso', 'taken', 1, 1, now() from identity.businesses
                  where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')$q$;
  end if;
  -- B679: the history of changes. A row for everyone has no business; these two have one.
  if to_regclass('billing.admin_changes') is not null then
    execute $q$insert into billing.admin_changes (business_id, what, before, after, reason)
                 select id, 'feature.texts', '{}', '{}', 'isolation' from identity.businesses
                  where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')$q$;
  end if;
end
$$;
-- dispatch.job_links (B653): one link per offer of a person with no login; no role reads it, only
-- definer functions. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('dispatch.job_links') is not null then
    execute $q$insert into dispatch.job_links (business_id, job_id, offer_id, tech_id, tech_percent,
                                               token_hash, made_by, ends_at)
                 select o.business_id, o.job_id, o.id, o.tech_id, 40, sha256(o.id::text::bytea),
                        o.sent_by, now()
                   from dispatch.job_offers o
                  where o.business_id in ('00000000-0000-0000-0000-00000000000a',
                                          '00000000-0000-0000-0000-00000000000b')$q$;
  end if;
end
$$;
-- dispatch.open_links and link_asks (B663): a link for anyone and who asked on it; no role reads them,
-- only definer functions. Dynamic so a missing table fails the function list below.
do $$
begin
  if to_regclass('dispatch.link_asks') is not null then
    execute $q$insert into dispatch.open_links (business_id, job_id, tech_percent, token_hash, made_by, ends_at)
                 select distinct on (o.business_id) o.business_id, o.job_id, 40, sha256(o.id::text::bytea),
                        o.sent_by, now()
                   from dispatch.job_offers o
                  where o.business_id in ('00000000-0000-0000-0000-00000000000a',
                                          '00000000-0000-0000-0000-00000000000b')
                  order by o.business_id, o.id$q$;
    execute $q$insert into dispatch.link_asks (business_id, open_link_id, name, phone, cookie_hash)
                 select l.business_id, l.id, 'Sam', '+15550000071', sha256('isolation')
                   from dispatch.open_links l$q$;
  end if;
end
$$;
-- dispatch.passes (B661): a job passed from one business to another; no role reads it, only
-- definer functions. One each way. Dynamic so a missing table fails the function list below.
do $$
begin
  if to_regclass('dispatch.passes') is not null then
    execute $q$insert into dispatch.passes (business_id, job_id, to_business_id, to_job_id, tech_id, link_id, state)
                 select l.business_id, l.job_id, j.business_id, j.id, l.tech_id, l.id, 'live'
                   from dispatch.job_links l
                   join jobs.jobs j on j.business_id <> l.business_id
                  where l.business_id in ('00000000-0000-0000-0000-00000000000a',
                                          '00000000-0000-0000-0000-00000000000b')
                    and j.business_id in ('00000000-0000-0000-0000-00000000000a',
                                          '00000000-0000-0000-0000-00000000000b')
                 on conflict do nothing$q$;
  end if;
end
$$;
-- identity.closed_businesses (B386): one close per business (an id and a time only); no role
-- reads it, only the database owner. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('identity.closed_businesses') is not null then
    execute $q$insert into identity.closed_businesses (business_id, closed_at) values
                 ('00000000-0000-0000-0000-00000000000a', now()),
                 ('00000000-0000-0000-0000-00000000000b', now())$q$;
  end if;
end
$$;
-- messaging.review_requests (B127): one planned review request per job; no role reads it, only
-- the cron sweep and definer functions. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('messaging.review_requests') is not null then
    execute $q$insert into messaging.review_requests (business_id, job_id, closed_at)
               select j.business_id, j.id, now() from jobs.jobs j
                where j.business_id in ('00000000-0000-0000-0000-00000000000a',
                                        '00000000-0000-0000-0000-00000000000b')
               on conflict do nothing$q$;
  end if;
end
$$;
-- messaging.receipt_sends (B319): one receipt sent mark per done job; no role reads it, only
-- definer functions. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('messaging.receipt_sends') is not null then
    execute $q$insert into messaging.receipt_sends (business_id, job_id, sent_at)
               select j.business_id, j.id, now() from jobs.jobs j
                where j.business_id in ('00000000-0000-0000-0000-00000000000a',
                                        '00000000-0000-0000-0000-00000000000b')
               on conflict do nothing$q$;
  end if;
end
$$;
-- messaging.untold_moves (B686): one row per move on the way with no message; no role reads it, only
-- definer functions. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('messaging.untold_moves') is not null then
    execute $q$insert into messaging.untold_moves (business_id, job_id, event_id)
               select e.business_id, e.job_id, e.id from jobs.job_events e
                where e.business_id in ('00000000-0000-0000-0000-00000000000a',
                                        '00000000-0000-0000-0000-00000000000b')
               on conflict do nothing$q$;
  end if;
end
$$;
-- messaging.push_tickets (B360): one kept Expo ticket per owner's phone; no role reads it, only
-- definer functions. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('messaging.push_tickets') is not null then
    execute $q$with t as (
                 insert into messaging.push_tokens (user_id, token)
                 select m.user_id, 'ExponentPushToken[iso-' || m.business_id || ']'
                   from identity.memberships m
                  where m.business_id in ('00000000-0000-0000-0000-00000000000a',
                                          '00000000-0000-0000-0000-00000000000b')
                    and m.user_id in ('00000000-0000-0000-0000-0000000000a1',
                                      '00000000-0000-0000-0000-0000000000b1')
                 returning id, token)
               insert into messaging.push_tickets (id, business_id, token_id)
               select 'iso-' || substr(t.token, 23, 36), substr(t.token, 23, 36)::uuid, t.id
                 from t$q$;
  end if;
end
$$;
-- support.feedback (B327): one feedback per member, the owner's too, so each sees their own row.
-- Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('support.feedback') is not null then
    execute $q$insert into support.feedback (business_id, user_id, text, screen, app_version, device)
               select m.business_id, m.user_id, 'Hard to find', 'me/help', '1.4.0', 'iPhone'
                 from identity.memberships m
                where m.business_id in ('00000000-0000-0000-0000-00000000000a',
                                        '00000000-0000-0000-0000-00000000000b')$q$;
  end if;
end
$$;
-- messaging.evening_summaries (B294): one sent day per business; no role reads it, only
-- definer functions. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('messaging.evening_summaries') is not null then
    execute $q$insert into messaging.evening_summaries (business_id, day) values
               ('00000000-0000-0000-0000-00000000000a', '2026-12-20'),
               ('00000000-0000-0000-0000-00000000000b', '2026-12-20')$q$;
  end if;
end
$$;
-- analytics.exports (B173): one queued job-list export per business, asked by its owner. No role
-- reads it, only definer functions. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('analytics.exports') is not null then
    execute $q$insert into analytics.exports (id, business_id, requested_by, kind, filters, jobs, state)
               values (gen_random_uuid(), '00000000-0000-0000-0000-00000000000a',
                       '00000000-0000-0000-0000-0000000000a0', 'jobs',
                       '{"businessId": "00000000-0000-0000-0000-00000000000a"}', 3000, 'building'),
                      (gen_random_uuid(), '00000000-0000-0000-0000-00000000000b',
                       '00000000-0000-0000-0000-0000000000b0', 'jobs',
                       '{"businessId": "00000000-0000-0000-0000-00000000000b"}', 3000, 'building')$q$;
  end if;
end
$$;
-- analytics.get_started (B329): one Hide per business, by its owner. No role reads it, only definer
-- functions. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('analytics.get_started') is not null then
    execute $q$insert into analytics.get_started (business_id, hidden_at, hidden_by)
               values ('00000000-0000-0000-0000-00000000000a', now(), '00000000-0000-0000-0000-0000000000a0'),
                      ('00000000-0000-0000-0000-00000000000b', now(), '00000000-0000-0000-0000-0000000000b0')$q$;
  end if;
end
$$;
-- files.attachments (B170): one finished photo per job, uploaded by the business's tech. No role
-- reads it; the API uses definer functions.
insert into files.attachments (id, business_id, job_id, kind, bucket, storage_path, mime_type,
                               size_bytes, sha256, uploaded_by, state, finished_at)
  select f.id, f.business_id, f.job_id, 'photo', 'job-media',
         format('%s/%s/%s', f.business_id, f.job_id, f.id), 'image/jpeg', 4000, repeat('a', 64),
         f.user_id, 'ready', now()
    -- A new id per row: gen_random_uuid() in a select list runs once per row.
    from (select gen_random_uuid() as id, j.business_id, j.id as job_id, m.user_id
            from jobs.jobs j
            join identity.memberships m on m.business_id = j.business_id
           where m.user_id in ('00000000-0000-0000-0000-0000000000a1',
                               '00000000-0000-0000-0000-0000000000b1')) f;
-- files.business_logos (B148): one ready logo per business, added by its owner.
insert into files.business_logos (id, business_id, file_name, mime_type, size_bytes, status,
                                  uploaded_by, ready_at) values
  (gen_random_uuid(), '00000000-0000-0000-0000-00000000000a', 'a.png', 'image/png', 4000, 'ready',
   '00000000-0000-0000-0000-0000000000a0', now()),
  (gen_random_uuid(), '00000000-0000-0000-0000-00000000000b', 'b.png', 'image/png', 4000, 'ready',
   '00000000-0000-0000-0000-0000000000b0', now());

-- jobs.estimates and jobs.estimate_lines (B332): one draft with a line per job; no role reads
-- them, only definer functions. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('jobs.estimates') is not null then
    execute $q$insert into jobs.estimates (business_id, job_id, number, version, status,
                 tax_basis_points, valid_days, subtotal_cents, tax_cents, total_cents, created_by)
               select j.business_id, j.id, 1000 + row_number() over (partition by j.business_id order by j.id),
                      1, 'draft', 0, 30, 100, 0, 100, j.created_by
                 from jobs.jobs j
                where j.business_id in ('00000000-0000-0000-0000-00000000000a',
                                        '00000000-0000-0000-0000-00000000000b')$q$;
    execute $q$insert into jobs.estimate_lines (business_id, estimate_id, position, text, quantity,
                 unit_cents, total_cents)
               select e.business_id, e.id, 1, 'Rekey', 1, 100, 100 from jobs.estimates e
                where e.business_id in ('00000000-0000-0000-0000-00000000000a',
                                        '00000000-0000-0000-0000-00000000000b')$q$;
  end if;
end
$$;

-- jobs.tech_adds (B435): one row per job, as if a tech added it; no role reads it, only definer
-- functions. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('jobs.tech_adds') is not null then
    execute $q$insert into jobs.tech_adds (business_id, job_id, added_by, customer_name, customer_email)
               select j.business_id, j.id, j.created_by, 'Carla', 'carla@example.com'
                 from jobs.jobs j
                where j.business_id in ('00000000-0000-0000-0000-00000000000a',
                                        '00000000-0000-0000-0000-00000000000b')$q$;
  end if;
end
$$;

-- jobs.next_time_notes (B866): one row per job; no role reads it, only definer functions.
insert into jobs.next_time_notes (business_id, job_id, body, written_by)
select j.business_id, j.id, 'Side gate sticks', j.created_by from jobs.jobs j
 where j.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');

-- jobs.unpaid_closes (B933): one row per job; no role reads it, only definer functions.
insert into jobs.unpaid_closes (business_id, job_id, price_cents, tech_percent, tech_shares_tax, tech_owns)
select j.business_id, j.id, 20000, 30, false, false from jobs.jobs j
 where j.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');

-- jobs.thanks (B867): one row per job; no role reads it, only definer functions.
insert into jobs.thanks (business_id, job_id, from_user, to_user, body)
select j.business_id, j.id, j.created_by,
       (select u.id from identity.users u where u.id <> j.created_by order by u.id limit 1), 'Nice one'
  from jobs.jobs j
 where j.business_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');

-- jobs.imports (B855): one import per business; no role reads it, only definer functions.
insert into jobs.imports (business_id, file_name, created_by, jobs, charged_cents, left_out_rows,
                          new_customers, first_day, last_day)
select b.id, 'Old jobs.xlsx', b.owner, 1, 100, 0, 0, '2025-01-02', '2025-01-02'
  from (values ('00000000-0000-0000-0000-00000000000a'::uuid, '00000000-0000-0000-0000-0000000000a0'::uuid),
               ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b0')) b(id, owner);

-- documents.invoices and documents.invoice_lines (B335): one draft with a line per job; no role
-- reads them, only definer functions. Dynamic so a missing table fails its named check below.
do $$
begin
  if to_regclass('documents.invoices') is not null then
    execute $q$insert into documents.invoices (business_id, job_id, number, version, status,
                 tax_basis_points, subtotal_cents, tax_cents, total_cents, created_by)
               select j.business_id, j.id, 1000 + row_number() over (partition by j.business_id order by j.id),
                      1, 'draft', 0, 100, 0, 100, j.created_by
                 from jobs.jobs j
                where j.business_id in ('00000000-0000-0000-0000-00000000000a',
                                        '00000000-0000-0000-0000-00000000000b')$q$;
    execute $q$insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity,
                 unit_cents, total_cents)
               select i.business_id, i.id, 1, 'Rekey', 1, 100, 100 from documents.invoices i
                where i.business_id in ('00000000-0000-0000-0000-00000000000a',
                                        '00000000-0000-0000-0000-00000000000b')$q$;
  end if;
end
$$;

-- Dan owns business A and is a tech in business B (B40). Added last so the fixtures above give
-- him no jobs, offers or ledger lines of his own.
insert into auth.users (id, phone, phone_confirmed_at)
  values ('00000000-0000-0000-0000-0000000000d0', '+15550000060', now());
insert into identity.users (id, phone, name)
  values ('00000000-0000-0000-0000-0000000000d0', '+15550000060', 'Dan');
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000d0', '00000000-0000-0000-0000-0000000000ad', null),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000d0', '00000000-0000-0000-0000-0000000000be', 35);

-- Coverage

select is(
  (select coalesce(array_agg(t::text order by t::text), '{}')
     from isolation_test.business_tables() t
    where not isolation_test.has_rows(t, '00000000-0000-0000-0000-00000000000a')
       or not isolation_test.has_rows(t, '00000000-0000-0000-0000-00000000000b')),
  '{}'::text[],
  'Given every business table, when its fixtures are checked, then it has rows of business A and business B'
);

-- A table without business_id is never read above, so each one is named here on purpose.
select is(
  (select coalesce(array_agg(c.oid::regclass::text order by 1), '{}')
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p')
      and n.nspname in (select isolation_test.app_schemas())
      and c.oid not in (select isolation_test.business_tables())
      and format('%s.%s', n.nspname, c.relname) not in (
        'identity.users',        -- people in many businesses: identity_rls.sql
        'identity.permissions',  -- global catalog, read-only
        'identity.sms_codes',    -- SMS login codes, before any business (B42): sms_codes.sql
        'identity.sms_verify_attempts', -- per-address verify limit (B42): sms_codes.sql
        'identity.login_emails', -- placeholder login emails (B42): sms_codes.sql
        'identity.email_codes',  -- emailed codes, before any business (B132): login_without_sms.sql
        'identity.email_verify_attempts', -- per-IP verify limit (B132): login_without_sms.sql
        'identity.user_logins',  -- login email and password hash, a login has no business (B132)
        'identity.login_attempts', -- password login lockout, a login has no business (B37): password_login.sql
        'identity.reserved_usernames', -- HMACs of used usernames, global (B37)
        'platform.rate_limit_counters', -- shared rate limit counters, keys as HMAC (B178): rate_limits.sql
        'platform.queue_kinds',  -- global catalog of queue kinds and their action (B224): queue.sql
        'platform.acting_person', -- who a core acts for, never seen committed (B662): job_doors.sql
        'platform.open_marks',   -- which guard a function has open, never seen committed (B843): open_marks.sql
        'jobs.copying', -- which copy a function has open, never seen committed (B661): passed_jobs.sql
        'platform.backup_storage_key', -- hash of the file backup's key, no business (B419): backup_reads_files.sql
        'platform.admins',       -- who may open the admin page, ids only, no business (B680): admin_door.sql
        'platform.admin_old_emails', -- an admin's login email before, 30 days, no business (B853): admin_old_emails.sql
        'billing.features',      -- global catalog of paid features (B677): billing_plans.sql
        'billing.plans',         -- global list of plans (B677)
        'billing.plan_features', -- what each plan has (B677)
        'billing.usage_days',    -- one count per feature and day for all businesses (B677)
        'audit.columns',         -- global list of audited columns, no one reads it
        'audit.login_events',    -- login log, a login has no business (B229): login_events.sql
        'messaging.push_tokens',  -- a phone is the person's (B73): push_tokens.sql
        'identity.deleted_accounts')),  -- deleted accounts, ids and times (B357): people_re_erase.sql
  '{}'::text[],
  'Given every table in the app schemas, when it is checked, then it has a business_id or is a named exception'
);

-- B357: the list of deleted accounts has no business (a deleted account may have had none).
select results_eq(
  $$select to_regclass('identity.deleted_accounts') is not null,
           exists (select 1 from pg_attribute a
                    where a.attrelid = to_regclass('identity.deleted_accounts')
                      and a.attname = 'business_id' and not a.attisdropped),
           coalesce((select relrowsecurity from pg_class where oid = to_regclass('identity.deleted_accounts')), false)$$,
  $$values (true, false, true)$$,
  'Given the table check, when it runs, then `identity.deleted_accounts` is a named exception with no business_id and RLS on'
);

select is(
  (select coalesce(array_agg(c.oid::regclass::text order by 1), '{}')
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p')
      and n.nspname in (select isolation_test.app_schemas())
      and not c.relrowsecurity),
  '{}'::text[],
  'Given every table in the app schemas, when it is checked, then row level security is on'
);

select is(
  (select coalesce(array_agg(format('%s %s', c.oid::regclass, r) order by 1), '{}')
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    cross join (values ('authenticated'), ('anon')) roles(r)
    where c.relkind in ('r', 'p')
      and n.nspname in (select isolation_test.app_schemas())
      and (has_table_privilege(r, c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
           or has_any_column_privilege(r, c.oid, 'INSERT, UPDATE, REFERENCES'))),
  '{}'::text[],
  'Given every table in the app schemas, when its grants are checked, then signed-in users and anon can only read it'
);

-- A grant on some columns only would hide a table from the read checks below, which group by
-- the business column. Named owner-only columns may be held back: definer functions read them.
select is(
  (select coalesce(array_agg(format('%s %s', t, r) order by 1), '{}')
     from isolation_test.business_tables() t
    cross join (values ('authenticated'), ('anon')) roles(r)
    where has_any_column_privilege(r, t, 'SELECT')
      and exists (select 1 from pg_attribute a
                   where a.attrelid = t and a.attnum > 0 and not a.attisdropped
                     and not has_column_privilege(r, t, a.attnum, 'SELECT')
                     and format('%s.%s', t, a.attname) not in (
                       'jobs.job_types.tech_percent'))), -- split percent, team.manage (B298)
  '{}'::text[],
  'Given every business table, when its grants are checked, then signed-in users and anon read whole rows (bar named owner-only columns) or nothing'
);

-- Views, materialized views, foreign tables and security definer functions skip RLS, so none may be open to the app roles.
select is(
  (select coalesce(array_agg(format('%s %s', c.oid::regclass, r) order by 1), '{}')
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    cross join (values ('authenticated'), ('anon')) roles(r)
    where c.relkind in ('v', 'm', 'f')
      and n.nspname in (select isolation_test.app_schemas())
      and has_any_column_privilege(r, c.oid, 'SELECT')
      and not (c.relkind = 'v' and exists (
        select 1 from unnest(c.reloptions) o
         where lower(o) in ('security_invoker=true', 'security_invoker=on', 'security_invoker=1',
                            'security_invoker=yes')))),
  '{}'::text[],
  'Given every view in the app schemas, when its grants are checked, then signed-in users and anon can read none that skips row level security'
);

select is(
  (select coalesce(array_agg(format('%s %s', p.oid::regprocedure, r) order by 1), '{}')
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    cross join (values ('authenticated'), ('anon')) roles(r)
    where p.prosecdef
      and n.nspname in (select isolation_test.app_schemas())
      and has_function_privilege(r, p.oid, 'EXECUTE')
      -- The RLS helpers (B34) must read memberships past their own policy. They return only the
      -- caller's own memberships, keyed by auth.uid(); platform_helpers.sql tests them.
      and not (r = 'authenticated' and p.oid in ('platform.my_business_ids()'::regprocedure,
                                                 'platform.can(uuid, text)'::regprocedure,
                                                 'platform.my_business_ids_with(text)'::regprocedure))
      -- Storage RLS asks these about the caller's own upload or read (B170); they answer only a
      -- boolean. files_storage_rls.sql tests them. Text, so a missing one is not a cast error.
      -- B173: the same for a saved export of the caller's own (large_export.sql tests it).
      -- B410: the same for an invoice's PDF (invoice_pdf.sql tests it).
      and not (r = 'authenticated' and p.oid::regprocedure::text in ('files.may_read(text,text)',
                                                                     'files.may_upload(text,text)',
                                                                     'analytics.may_read_export(text,text)',
                                                                     'documents.may_read_invoice(text,text)'))
      -- B419: Storage RLS asks it about the file backup's own key; it answers only a boolean
      -- (backup_reads_files.sql tests it).
      and not (r = 'anon' and p.oid::regprocedure::text = 'files.backup_may_read()')),
  '{}'::text[],
  'Given every security definer function in the app schemas, when its grants are checked, then signed-in users and anon can run none'
);

-- The API role (ADR 0014) runs only its granted functions and touches no table directly.
select is(
  (select coalesce(array_agg(c.oid::regclass::text order by 1), '{}')
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p', 'v', 'm', 'f')
      and n.nspname in (select isolation_test.app_schemas())
      and has_any_column_privilege('jovi_api', c.oid, 'SELECT, INSERT, UPDATE, REFERENCES')),
  '{}'::text[],
  'Given every table in the app schemas, when its grants are checked, then the API role has no direct access'
);
select is(
  (select coalesce(array_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text), '{}')
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in (select isolation_test.app_schemas())
      and has_schema_privilege('jovi_api', n.oid, 'USAGE')
      and has_function_privilege('jovi_api', p.oid, 'EXECUTE')
      and p.prosecdef),
  array['analytics.business_time_zone(uuid)', 'analytics.call_again(uuid)',
        'analytics.confirm_get_started_setup(uuid)',
        'analytics.export_to_build(uuid,uuid)',
        'analytics.fail_export(uuid,uuid)', 'analytics.finish_export(uuid,uuid,integer)',
        'analytics.get_started(uuid)', 'analytics.get_started_needed(uuid)', -- B537
        'analytics.get_started_with_address(uuid)', -- B994
        'analytics.hide_get_started(uuid)',
        'analytics.history_months(uuid)',
        'analytics.money_to_act_on(uuid,integer)',
        'analytics.month_breakdowns(uuid,text)', 'analytics.month_by_area(uuid,text)',
        'analytics.month_numbers(uuid,text)', 'analytics.own_month(uuid,text)',
        'analytics.own_week(uuid,date)', 'analytics.owner_insights(uuid,text,uuid)',
        'analytics.read_export(uuid,uuid)', 'analytics.returning_customers(uuid,text)',
        'analytics.set_monthly_goal(uuid,bigint)',
        'analytics.settle_up(uuid,uuid)',
        'analytics.settle_ups(uuid,uuid,timestamp with time zone,uuid,integer)',
        'analytics.settlement_export(uuid,uuid)',
        'analytics.start_jobs_export(uuid,uuid,jsonb,integer)', 'analytics.tech_pay_of(uuid,text)',
        'audit.record_compare_export(uuid,integer)',
        'audit.record_jobs_export(uuid,integer)', 'audit.record_login(uuid,text)',
        'audit.record_login(uuid,text,text)',
        'audit.record_queued_jobs_export(uuid,uuid,integer)',
        'audit.record_settlement_export(uuid,uuid,integer)',
        'audit.record_tech_pay_export(uuid,integer)',
        -- B681: the admin page; each checks the caller with platform.check_admin first.
        'billing.admin_business(uuid,uuid)',
        'billing.admin_businesses(uuid,text,bigint,uuid,integer)',
        'billing.admin_change_email(uuid,uuid)', -- B681: only the system, refuses a caller
        'billing.admin_changes_page(uuid,uuid,timestamp with time zone,uuid,integer)',
        'billing.admin_emails()', -- B848: only the system, refuses a caller
        'billing.admin_plans(uuid)',
        'billing.admin_set_business_feature(uuid,uuid,text,text,integer,timestamp with time zone,text,jsonb)',
        'billing.admin_set_business_plan(uuid,uuid,text,text,text)',
        'billing.admin_set_plan(uuid,text,jsonb,text,jsonb)', -- B848
        'billing.admin_set_switch(uuid,text,boolean,integer,text,jsonb)', -- B848
        'billing.admin_switches(uuid)', -- B848
        'billing.give_back(uuid,text,text)', 'billing.take(uuid,text,text,integer)', -- B677
        'customers.by_id(uuid,uuid)', 'customers.edit(uuid,uuid,jsonb)',
        'customers.erase(uuid,uuid)',
        'customers.filter_choices(uuid)', -- B1002
        'customers.find_by_phone(uuid,text)', 'customers.list(uuid,text,text,text,uuid,integer,text,jsonb)', 'customers.list_saved_filters(uuid)', 'customers.save_filters(uuid,text,jsonb)', -- B1002
        'customers.search(uuid,text,text,timestamp with time zone,uuid,integer,boolean)',
        'dispatch.accept_job_link(bytea,bytea,text)', -- B654
        'dispatch.accept_offer(uuid,uuid)',
        'dispatch.ask_for_job(bytea,bytea,text,text)', -- B663
        'dispatch.assign_job(uuid,uuid,uuid,boolean)',
        'dispatch.availability_of(uuid)',
        'dispatch.close_job_link(bytea,bytea,jsonb)', -- B656
        'dispatch.close_view_job_link(bytea,bytea)', -- B656
        'dispatch.decline_job_link(bytea)', -- B654
        'dispatch.decline_offer(uuid,uuid)',
        'dispatch.give_back_job_link(bytea,bytea,text)', -- B655
        'dispatch.hand_back(uuid,uuid,text)',
        'dispatch.job_asks(uuid,uuid)', -- B663
        'dispatch.job_link_page(bytea,bytea)', -- B654
        'dispatch.job_links_of(uuid,uuid)', -- B653
        'dispatch.look_at_pass(bytea)', -- B661
        'dispatch.make_open_link(uuid,uuid,smallint,bytea)', -- B663
        'dispatch.make_open_link_again(uuid,uuid,uuid,bytea)', -- B663
        'dispatch.make_pass_code(bytea,bytea,bytea)', -- B661
        'dispatch.move_job_link(bytea,bytea,text)', -- B655
        'dispatch.my_open_offers()',
        'dispatch.offer_point(uuid,uuid)', 'dispatch.offer_view(uuid,uuid)',
        'dispatch.pull_back_job(uuid,uuid)',
        'dispatch.remove_ask(uuid,uuid,uuid)', -- B663
        'dispatch.renew_link(uuid,uuid,uuid,bytea)', -- B653
        'dispatch.renew_link_again(uuid,uuid,uuid,bytea)', -- B653
        'dispatch.send_link(uuid,uuid,uuid,text,text,smallint,bytea)', -- B653
        'dispatch.send_link_again(uuid,uuid,uuid,bytea)', -- B653
        'dispatch.send_offers(uuid,uuid,uuid[],text)',
        'dispatch.send_offers_again(uuid,uuid,uuid[],uuid[],jsonb)', -- B698
        'dispatch.set_availability(uuid,boolean)',
        'dispatch.stop_link(uuid,uuid,uuid)', -- B653
        'dispatch.stop_open_link(uuid,uuid)', -- B663
        'dispatch.take_back_job(uuid,uuid,uuid,boolean)',
        'dispatch.take_pass(uuid,bytea)', -- B661
        'dispatch.taken_pass(uuid,uuid)', -- B661
        'dispatch.techs_free_at(uuid,timestamp with time zone,integer)', -- B499
        'dispatch.unavailable_techs(uuid)',
        'dispatch.undo_accept(uuid,uuid)', -- B898
        'dispatch.withdraw_ask(bytea,bytea)', -- B663
        'documents.cancel_invoice(uuid,uuid,timestamp with time zone)', -- B591
        'documents.canceled_invoice(uuid,uuid)', -- B591
        'documents.create_invoice(uuid,uuid,jsonb)',
        'documents.edit_invoice(uuid,uuid,jsonb,timestamp with time zone)', -- B570
        'documents.hold_invoice_email(uuid,uuid,uuid,timestamp with time zone)', -- B525
        'documents.invoice(uuid,uuid)', 'documents.invoice_inbox(uuid,uuid)', -- B455
        'documents.invoice_pdf(uuid,uuid)',
        'documents.invoice_to_email(uuid,uuid,uuid)', 'documents.job_invoice(uuid,uuid)',
        'documents.pay_invoice(uuid,uuid,text)', 'documents.resend_invoice(uuid,uuid)',
        'documents.revise_invoice(uuid,uuid)',
        'documents.send_invoice(uuid,uuid,text,timestamp with time zone)', -- B570
        'documents.settle_invoice_email(uuid,uuid,uuid,boolean)', -- B451
        'documents.undo_invoice_paid(uuid,uuid)',
        'documents.undone_invoice(uuid,uuid)',
        'files.close_photo(uuid,uuid)',
        'files.finish_logo(uuid,uuid)',
        'files.finish_upload(uuid,uuid)',
        'files.job_attachments(uuid,uuid,timestamp with time zone,uuid,integer)',
        'files.logo_for_invoice(uuid,uuid)', -- B454
        'files.logo_of(uuid)', 'files.logo_target(uuid,uuid)',
        'files.mark_files_removed(uuid,uuid[])', 'files.mark_logos_removed(uuid,uuid[])',
        'files.read_target(uuid,uuid)', 'files.remove_logo(uuid)',
        'files.stale_files(uuid,integer)',
        'files.start_logo(uuid,uuid,text,text,integer)',
        'files.start_upload(uuid,uuid,uuid,text,text,integer,text,integer,integer,integer)',
        'identity.add_time_off(uuid,uuid,uuid,date,date)',
        'identity.business_details(uuid)', 'identity.business_split(uuid)',
        'identity.business_tax_rate(uuid)', -- B597
        'identity.cancel_invite(uuid,uuid)',
        'identity.change_login_email(uuid,text,uuid)', 'identity.change_password(uuid,text,uuid)',
        'identity.check_business_manage(uuid)',
        'identity.create_business(uuid,text,text,smallint,text)',
        'identity.create_invite(uuid,text,text,text,text,smallint,bytea)', -- B477
        'identity.delete_my_account(boolean)', 'identity.disable_member(uuid,uuid)',
        'identity.edit_outside_tech(uuid,uuid,text,text,smallint)', -- B652
        'identity.email_add_code(text,text,text,text,timestamp with time zone,timestamp with time zone,uuid)',
        'identity.email_add_wrong_try(uuid)', 'identity.email_delete_old(timestamp with time zone)',
        'identity.email_mark_used(uuid,timestamp with time zone)', 'identity.email_newest_code(text,text)',
        'identity.email_newest_code(text,text,uuid)',
        'identity.email_release_code(uuid,timestamp with time zone)',
        'identity.email_send_counts(text,text,text,timestamp with time zone,timestamp with time zone)',
        'identity.email_try_verify_call(text,timestamp with time zone,timestamp with time zone,integer)',
        'identity.enable_member(uuid,uuid)', 'identity.erase_member(uuid,uuid)',
        'identity.join_invite(bytea)', 'identity.join_invite(bytea,text)', 'identity.leave_business(uuid)',
        'identity.list_outside_techs(uuid,uuid,integer)', -- B652
        'identity.list_time_off(uuid,date)',
        'identity.login_attempt_forget(uuid[])',
        'identity.login_attempt_take(text[],text,timestamp with time zone,timestamp with time zone,integer,integer)',
        'identity.login_attempts_clear(text[])', 'identity.login_email_of(uuid)',
        'identity.member_time_zone(uuid)', 'identity.my_account_deletion()',
        'identity.my_businesses()', 'identity.my_name()', 'identity.my_phone()',
        'identity.password_reset_save(uuid,text)',
        'identity.password_reset_save(uuid,text,text[])',
        'identity.password_reset_save(uuid,text,text[],text)',
        'identity.past_members(uuid)',
        'identity.pending_invites(uuid)', 'identity.phone_is_removed(text)',
        'identity.preview_invite(bytea)',
        'identity.remember_web_session(uuid,uuid)',
        'identity.remove_outside_tech(uuid,uuid)', -- B652
        'identity.remove_time_off(uuid,uuid)',
        'identity.resend_invite(uuid,uuid,text,text,text,bytea)', -- B477
        'identity.save_login_email(uuid,text)', 'identity.save_username(uuid,text,text,uuid)',
        'identity.set_business_split(uuid,smallint)',
        'identity.set_member_notes(uuid,uuid,text)',
        'identity.set_member_percent(uuid,uuid,smallint,boolean)',
        'identity.sign_up_account(uuid,text,text,text,text)',
        'identity.sms_add_code(text,text,text,timestamp with time zone,timestamp with time zone)',
        'identity.sms_add_wrong_try(uuid)', 'identity.sms_delete_old(timestamp with time zone)',
        'identity.sms_mark_used(uuid,timestamp with time zone)', 'identity.sms_newest_code(text)',
        'identity.sms_release_code(uuid,timestamp with time zone)',
        'identity.sms_send_counts(text,text,timestamp with time zone,timestamp with time zone)',
        'identity.sms_try_verify_call(text,timestamp with time zone,timestamp with time zone,integer)',
        'identity.team_members(uuid)',
        'identity.update_business(uuid,text,text,boolean,text,jsonb,boolean,jsonb,boolean,smallint,boolean,integer,boolean,boolean)',
        'identity.user_id_by_phone(text)', 'identity.user_login_by_email(text)',
        'identity.user_login_by_username(text)', 'identity.user_login_email_taken(text)',
        'identity.user_login_of(uuid)',
        'identity.web_session_ends_at(uuid,uuid)',
        'jobs.add_job_type(uuid,text,text,integer,integer,integer,jsonb)',
        -- B435: a tech adds a job for themself (undo_own_job takes it back).
        'jobs.add_own_job(uuid,uuid,text,text,text,text,uuid,timestamp with time zone,integer,text,jsonb,boolean,jsonb)',
        'jobs.archive_job_type(uuid,uuid)',
        'jobs.board(uuid)', 'jobs.calendar(uuid,date,integer,boolean)', 'jobs.cancel_job(uuid,uuid,text)',
        'jobs.cancel_reason(uuid,uuid)',
        'jobs.canceled_view(uuid,uuid)',
        'jobs.check_job_create(uuid)',
        'jobs.close_job(uuid,uuid,text,jsonb,text)', 'jobs.close_view(uuid,uuid,text)',
        'jobs.closed_job(uuid,uuid)',
        'jobs.correct_amount(uuid,uuid,jsonb)', 'jobs.correct_view(uuid,uuid)',
        'jobs.corrected_job(uuid,uuid)',
        'jobs.correction_peek(uuid,uuid)',
        'jobs.create_estimate(uuid,uuid,jsonb)',
        'jobs.create_job(uuid,uuid,text,text,text,uuid,timestamp with time zone,boolean,integer,text,text,jsonb,boolean,integer,integer)',
        'jobs.decide_estimate(uuid,uuid,text,text)', -- B533
        'jobs.decide_estimate_by_hand(uuid,uuid,text,text,bigint,timestamp with time zone)',
        'jobs.do_job_now(uuid,uuid,uuid,boolean)', -- B764
        'jobs.edit_estimate(uuid,uuid,jsonb,timestamp with time zone)',
        'jobs.edit_job(uuid,uuid,jsonb,boolean)', 'jobs.edit_job_type(uuid,uuid,jsonb)',
        'jobs.estimate(uuid,uuid)', 'jobs.estimate_inbox(uuid,uuid)', -- B333
        'jobs.free_techs(uuid,uuid)', 'jobs.give_thanks(uuid,uuid,text)', 'jobs.import_facts(uuid,text[],date,date)', 'jobs.job_detail(uuid,uuid)', 'jobs.job_estimate(uuid,uuid)', 'jobs.job_history(uuid,uuid)', 'jobs.job_id_state(uuid,uuid)',
        'jobs.job_money(uuid,uuid)', 'jobs.job_now(uuid,uuid)',
        'jobs.job_percent_peek(uuid,uuid)',
        'jobs.job_thanks(uuid,uuid)', 'jobs.job_type_for_edit(uuid,uuid,uuid)',
        'jobs.job_type_for_job(uuid,uuid)', 'jobs.job_type_percents(uuid)',
        'jobs.jobs_table(uuid,text,text[],uuid[],uuid[],uuid,text[],integer,integer,timestamp with time zone,timestamp with time zone,text[],integer[],integer[],timestamp with time zone,timestamp with time zone,boolean,timestamp with time zone,integer,integer,timestamp with time zone,uuid,integer,text[],timestamp with time zone,timestamp with time zone,boolean,boolean,integer,integer)', -- B594, B745
        'jobs.leave_next_time_note(uuid,uuid,text)', 'jobs.list_imports(uuid)', 'jobs.list_job_types(uuid)',
        'jobs.list_saved_filters(uuid)', 'jobs.load_trade_pack(uuid,text,jsonb)',
        'jobs.mark_paid(uuid,uuid,jsonb)', 'jobs.mark_paid_view(uuid,uuid)', -- B933
        'jobs.move_status(uuid,uuid,text,double precision,double precision,double precision)',
        'jobs.my_schedule(date,integer)', 'jobs.my_thanks()', 'jobs.next_time_note(uuid,uuid)', 'jobs.own_step_times(uuid,uuid)', 'jobs.own_usual_length(uuid,uuid)', 'jobs.picked_place(uuid,text)',
        'jobs.remember_pick(uuid,text,jsonb)', 'jobs.remove_next_time_note(uuid,uuid)', 'jobs.resend_estimate(uuid,uuid)', -- B532
        'jobs.revise_estimate(uuid,uuid)',
        'jobs.save_customer_email(uuid,uuid,text)',
        'jobs.save_filters(uuid,text,jsonb)', 'jobs.save_import(uuid,uuid,jsonb,jsonb)', 'jobs.save_place(uuid,uuid,jsonb)',
        'jobs.search_jobs(uuid,text,text[],uuid[],uuid[],uuid,text[],integer,integer,timestamp with time zone,timestamp with time zone,timestamp with time zone,uuid,integer,text[],integer[],integer[],timestamp with time zone,timestamp with time zone,text[],timestamp with time zone,timestamp with time zone,boolean)',
        'jobs.send_estimate(uuid,uuid,timestamp with time zone)',
        'jobs.set_job_percent(uuid,uuid,smallint)', 'jobs.set_job_type_percent(uuid,uuid,smallint)',
        'jobs.set_lead_source(uuid,uuid,text)', -- B1050
        'jobs.thanks_seen(uuid)', 'jobs.undo_import(uuid,uuid)', 'jobs.undo_own_job(uuid,uuid)',
        'jobs.usual_area(uuid)',
        'jobs.work_view(uuid,uuid)',
        'ledger.ask_fix(uuid,uuid,text,text)',
        'ledger.balances(uuid)', 'ledger.close_preview_view(uuid,uuid)', 'ledger.close_settlement(uuid,uuid,bigint)',
        'ledger.entries_page(uuid,uuid,timestamp with time zone,uuid,integer)',
        'ledger.fix_requests_page(uuid,text,timestamp with time zone,uuid,integer)',
        'ledger.job_line(uuid,uuid)',
        'ledger.jobs_to_settle(uuid,integer)',
        'ledger.settlement_view(uuid,uuid)',
        'ledger.settlements_page(uuid,uuid,timestamp with time zone,uuid,integer)',
        'messaging.alert_stuck_job(uuid,uuid)',
        'messaging.alert_unanswered_offers(integer,integer)',
        'messaging.ask_receipt(uuid,uuid,text)', -- B717
        'messaging.due_push_tickets(uuid,integer)',
        'messaging.email_context(uuid,text)',
        'messaging.estimate_email(uuid,uuid,uuid)', 'messaging.estimate_page(uuid,uuid,text)', -- B333, B532, B533
        'messaging.evening_summary(uuid,date)',
        'messaging.forget_push_tokens(text[])',
        'messaging.hold_estimate_email(uuid,uuid,uuid,timestamp with time zone)', -- B525
        'messaging.hold_receipt(uuid,uuid,timestamp with time zone)', -- B692
        'messaging.hold_review_request(uuid,uuid,timestamp with time zone)', -- B692
        'messaging.keep_push_tickets(uuid,jsonb)',
        'messaging.mark_read(uuid)',
        'messaging.mark_receipt_failed(uuid,uuid)', 'messaging.mark_receipt_sent(uuid,uuid)', -- B692
        'messaging.notice_facts(uuid)', -- B886
        'messaging.notifications_page(uuid,timestamp with time zone,uuid,integer)',
        'messaging.notify_offers(uuid,uuid)', 'messaging.on_the_way_email(uuid,uuid,uuid)',
        'messaging.push_tokens_of(uuid)',
        'messaging.quiet_hours_of(uuid)',
        'messaging.receipt_email(uuid,uuid,uuid)', 'messaging.receipt_page(uuid,uuid,text)',
        'messaging.receipt_state(uuid,uuid)', -- B717
        'messaging.register_push_token(text,uuid)',
        'messaging.remind_scheduled_jobs(integer,integer)',
        'messaging.remove_push_token(text)',
        'messaging.reply_address(uuid)',
        'messaging.review_request_email(uuid,uuid)',
        'messaging.set_quiet_hours(uuid,time without time zone,time without time zone)',
        'messaging.set_setting(uuid,text,boolean)',
        'messaging.settings_of(uuid)',
        'messaging.settle_estimate_email(uuid,uuid,uuid,boolean)', -- B532
        'messaging.settle_on_the_way(uuid,uuid,uuid,boolean)', -- B686
        'messaging.settle_push_tickets(uuid,text[],text[])',
        -- B435: the queue worker's notice of a job a tech added (no caller).
        'messaging.tell_job_added(uuid,uuid)',
        'messaging.unsubscribe_email(uuid,text)', 'messaging.unsubscribe_target(uuid)',
        'platform.add_event(uuid,text,timestamp with time zone,jsonb)',
        'platform.check_admin(uuid)', -- B680
        'platform.claim_events(integer)',
        'platform.claim_idempotency_key(uuid,uuid,text)', 'platform.claim_queue(integer)',
        'platform.email_cap_owner(uuid)', -- B526: whose day count an email of a business is on
        'platform.enqueue(uuid,text,jsonb,timestamp with time zone)',
        'platform.event_delivered(uuid)', 'platform.event_failed(uuid,text)',
        -- B467: an event or queue item that waits for a later day, without spending a try.
        'platform.event_later(uuid,timestamp with time zone)',
        'platform.is_admin()', -- B680
        'platform.queue_done(uuid)', 'platform.queue_failed(uuid,text)',
        'platform.queue_later(uuid,timestamp with time zone)',
        'platform.save_idempotency_answer(uuid,uuid,jsonb)',
        'platform.take_rate_limits_wait(text[],text[],integer[],integer[])',
        'support.feedback_email(uuid)', 'support.send_feedback(uuid,text,text,text,text)',
        'support.sender_is_member(uuid)'],
  'Given every security definer function, when its grants are checked, then the API role runs only the listed ones, with the new `platform.enqueue(uuid,text,jsonb,timestamp with time zone)` and `platform.take_rate_limits_wait(text[],text[],integer[],integer[])` (`take_rate_limits` now wraps it as security invoker)'
);

-- Permissions

-- The API sets the caller's token on its DB session; these are the claims the token hook writes.
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000000a0',
  'business_id', '00000000-0000-0000-0000-00000000000a',
  'permissions', (select json_agg(key) from identity.permissions))::text, true);
set local role authenticated;
select is(isolation_test.foreign_rows_seen('00000000-0000-0000-0000-00000000000a'), '{}'::text[],
  'Given an owner of business A with their token, when they read every business table, then they get no row of business B');
-- Guards against a green check from a caller who sees nothing at all.
select is(
  (select coalesce(array_agg(t::text order by t::text), '{}')
     from isolation_test.business_tables() t
    where has_any_column_privilege('authenticated', t, 'SELECT')
      and not exists (select 1 from isolation_test.rows_seen() s
                       where s.tbl = t::text and s.business = '00000000-0000-0000-0000-00000000000a')),
  '{}'::text[],
  'Given an owner of business A with their token, when they read every business table they may read, then they see rows of business A'
);
-- B172: the queue is checked by name, so a missing table fails here too (one null row: refused).
select is(
  (select array_agg(s.n is null) from isolation_test.rows_seen() s where s.tbl = 'platform.queue'),
  array[true],
  'Given queue rows of business A and B, when an owner of A reads `platform.queue`, then they see none'
);
-- B177: the summary is checked by name too (one null row: refused).
select is(
  (select array_agg(s.n is null) from isolation_test.rows_seen() s where s.tbl = 'analytics.monthly_stats'),
  array[true],
  'Given `monthly_stats` rows of business A and B, when an owner of A reads `analytics.monthly_stats`, then they see none'
);
-- B127: planned review requests are checked by name too (one null row: refused).
select is(
  (select array_agg(s.n is null) from isolation_test.rows_seen() s
    where s.tbl = 'messaging.review_requests'),
  array[true],
  'Given `review_requests` rows of business A and B, when an owner of A reads `messaging.review_requests`, then they see none'
);
-- B226: remembered picks are checked by name too (one null row: refused).
select is(
  (select array_agg(s.n is null) from isolation_test.rows_seen() s where s.tbl = 'jobs.picked_places'),
  array[true],
  'Given `picked_places` rows of business A and B, when an owner of A reads `jobs.picked_places`, then they see none'
);
-- B230: the list of erased customers is checked by name too (one null row: refused, no B row).
select is(
  (select array_agg(s.business is distinct from '00000000-0000-0000-0000-00000000000b' order by 1)
     from isolation_test.rows_seen() s where s.tbl = 'platform.erased_customers'),
  array[true],
  'Given businesses A and B each with an erased customer, when the isolation test reads the list as A, then no row of B is seen'
);
-- B232: the list of erased members is checked by name too (one null row: refused, no B row).
select is(
  (select array_agg(s.n is null order by 1)
     from isolation_test.rows_seen() s where s.tbl = 'identity.erased_members'),
  array[true],
  'Given businesses A and B each with an erased member, when the isolation test reads the list as A, then it is refused and no row of B is seen'
);
-- B386: the list of closed businesses is checked by name too (one null row: refused, no B row).
select is(
  (select array_agg(s.n is null order by 1)
     from isolation_test.rows_seen() s where s.tbl = 'identity.closed_businesses'),
  array[true],
  'Given businesses A and B each on the closed list, when the isolation test reads the list as A, then it is refused and no row of B is seen'
);
-- B173: saved exports are checked by name too (one null row: refused).
select is(
  (select array_agg(s.n is null) from isolation_test.rows_seen() s where s.tbl = 'analytics.exports'),
  array[true],
  'Given `analytics.exports` rows of business A and B, when an owner of A reads `analytics.exports`, then they see none'
);
-- B329: the get started Hide is checked by name too (one null row: refused).
select is(
  (select array_agg(s.n is null) from isolation_test.rows_seen() s where s.tbl = 'analytics.get_started'),
  array[true],
  'Given `analytics.get_started` rows of business A and B, when an owner of A reads `analytics.get_started`, then they see none'
);
-- B332: estimates are checked by name too (one null row each: refused).
select is(
  (select array_agg(s.n is null) from isolation_test.rows_seen() s where s.tbl = 'jobs.estimates'),
  array[true],
  'Given `jobs.estimates` rows of business A and B, when an owner of A reads `jobs.estimates`, then they see none'
);
select is(
  (select array_agg(s.n is null) from isolation_test.rows_seen() s where s.tbl = 'jobs.estimate_lines'),
  array[true],
  'Given `jobs.estimate_lines` rows of business A and B, when an owner of A reads `jobs.estimate_lines`, then they see none'
);
-- B435: what a tech typed is checked by name too (one null row: refused).
select is(
  (select array_agg(s.n is null) from isolation_test.rows_seen() s where s.tbl = 'jobs.tech_adds'),
  array[true],
  'Given `jobs.tech_adds` rows of business A and B, when an owner of A reads `jobs.tech_adds`, then they see none'
);
select is(
  (select array_agg(s.n is null) from isolation_test.rows_seen() s where s.tbl = 'jobs.imports'),
  array[true],
  'Given `jobs.imports` rows of business A and B, when an owner of A reads `jobs.imports`, then they see none'
);
select is(
  (select array_agg(s.n is null) from isolation_test.rows_seen() s where s.tbl = 'jobs.next_time_notes'),
  array[true],
  'Given `jobs.next_time_notes` rows of business A and B, when an owner of A reads `jobs.next_time_notes`, then they see none'
);
select is(
  (select array_agg(s.n is null) from isolation_test.rows_seen() s where s.tbl = 'jobs.unpaid_closes'),
  array[true],
  'Given `jobs.unpaid_closes` rows of business A and B, when an owner of A reads `jobs.unpaid_closes`, then they see none'
);
select is(
  (select array_agg(s.n is null) from isolation_test.rows_seen() s where s.tbl = 'jobs.thanks'),
  array[true],
  'Given `jobs.thanks` rows of business A and B, when an owner of A reads `jobs.thanks`, then they see none'
);
-- B335: invoices are checked by name too (one null row each: refused).
select is(
  (select array_agg(s.n is null) from isolation_test.rows_seen() s where s.tbl = 'documents.invoices'),
  array[true],
  'Given `documents.invoices` rows of business A and B, when an owner of A reads `documents.invoices`, then they see none'
);
select is(
  (select array_agg(s.n is null) from isolation_test.rows_seen() s where s.tbl = 'documents.invoice_lines'),
  array[true],
  'Given `documents.invoice_lines` rows of business A and B, when an owner of A reads `documents.invoice_lines`, then they see none'
);
reset role;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a1","business_id":"00000000-0000-0000-0000-00000000000a","permissions":["job.accept"]}',
  true);
set local role authenticated;
select is(isolation_test.foreign_rows_seen('00000000-0000-0000-0000-00000000000a'), '{}'::text[],
  'Given a tech of business A with their token, when they read every business table, then they get no row of business B');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c0"}', true);
set local role authenticated;
select is(isolation_test.foreign_rows_seen(null), '{}'::text[],
  'Given a signed-in user whose token has no business, when they read every business table, then they get no rows of a business they are not in');
reset role;

select set_config('request.jwt.claims', '', true);
set local role anon;
select is(isolation_test.foreign_rows_seen(null), '{}'::text[],
  'Given the anon role, when it reads every business table, then it gets no rows');
reset role;

-- One person in two businesses (B40, ADR 0010): the rows of each business follow the role in
-- that business, never the other one.
create function isolation_test.tables_seen(biz uuid) returns text[]
language sql as $$
  select coalesce(array_agg(distinct s.tbl order by s.tbl), '{}') from isolation_test.rows_seen() s
   where s.business = biz and s.n is not null
$$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0"}', true);
set local role authenticated;
create temp table owner_a_tables as
  select isolation_test.tables_seen('00000000-0000-0000-0000-00000000000a') as tables;
reset role;
grant select on owner_a_tables to authenticated;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d0"}', true);
set local role authenticated;
select is(
  isolation_test.tables_seen('00000000-0000-0000-0000-00000000000b'),
  array['identity.businesses', 'identity.memberships', 'identity.role_permissions',
        'identity.roles', 'jobs.job_types'],
  'Given Dan owns business A and is a tech in B, when he reads every business table, then in B he sees only the rows a tech sees by membership alone'
);
-- Narrowed: these six tables hold only the caller's own rows, so Dan sees none of the owner's.
-- The exact table list for B above still catches any leak of them across businesses.
select is(
  isolation_test.tables_seen('00000000-0000-0000-0000-00000000000a'),
  (select array(select t from unnest(tables) t
                 where t not in ('analytics.monthly_goals', 'dispatch.availability',
                                 'jobs.saved_filters', 'messaging.notifications',
                                 'messaging.quiet_hours', 'messaging.settings',
                                 'support.feedback'))
     from owner_a_tables),
  'Given the same Dan, when he reads every business table, then in A he sees the same tables as the owner of A, bar the owner''s own notifications, quiet hours, availability, goal, saved filters and feedback'
);
reset role;

update identity.memberships set active = false
 where business_id = '00000000-0000-0000-0000-00000000000b'
   and user_id = '00000000-0000-0000-0000-0000000000d0';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d0"}', true);
set local role authenticated;
select is(
  isolation_test.tables_seen('00000000-0000-0000-0000-00000000000b')
    || isolation_test.tables_seen('00000000-0000-0000-0000-00000000000a'),
  (select array(select t from unnest(tables) t
                 where t not in ('analytics.monthly_goals', 'dispatch.availability',
                                 'jobs.saved_filters', 'messaging.notifications',
                                 'messaging.quiet_hours', 'messaging.settings',
                                 'support.feedback'))
     from owner_a_tables),
  'Given Dan membership in B is disabled, when he reads every business table, then he sees no row of B and A is unchanged'
);
reset role;
update identity.memberships set active = true
 where business_id = '00000000-0000-0000-0000-00000000000b'
   and user_id = '00000000-0000-0000-0000-0000000000d0';

-- Permission matrix (product-spec 8.6): each action row and the keys that guard it. Who holds a
-- key is a role's choice; this checks the keys match the catalog both ways.
select set_eq(
  $$select key from identity.permissions$$,
  $$select key from (values
      ('Create and assign jobs', 'job.create'), ('Create and assign jobs', 'job.assign'),
      ('Create and assign jobs', 'job.add_own'),
      ('See jobs', 'job.view_all'),
      ('Accept, statuses, close', 'job.accept'), ('Accept, statuses, close', 'job.update_status'),
      ('Accept, statuses, close', 'job.close'),
      ('Edit amount after close', 'job.change_amount_after_close'),
      ('Cancel job', 'job.cancel'),
      ('See customer details', 'customer.view'),
      ('Edit a customer', 'customer.edit'),
      ('Erase customer data (CCPA)', 'customer.erase'),
      ('Balances and settlements', 'balance.view_all'), ('Balances and settlements', 'balance.view_own'),
      ('Balances and settlements', 'settlement.manage'),
      ('Monthly analytics', 'analytics.view_all'),
      ('Export to Excel', 'export.run'),
      ('Import from Excel', 'import.run'),
      ('Manage techs and split percents', 'team.manage'),
      ('Erase a team member''s data on request', 'team.erase'),
      ('Business settings, permissions', 'business.manage')) matrix(action, key)$$,
  'Given the permission matrix, when the permission catalog is read, then every action row has its keys and the catalog has no other key'
);

-- B464: the doors of customers who come back answer another business as no business at all.
create function isolation_test.returning_of_b() returns text language plpgsql as $$
begin
  return concat(analytics.returning_customers('00000000-0000-0000-0000-00000000000b', null) ->> 'outcome', ' ',
                analytics.call_again('00000000-0000-0000-0000-00000000000b') ->> 'outcome');
exception when undefined_function then return 'missing';
end
$$;
grant usage on schema isolation_test to jovi_api;
grant execute on function isolation_test.returning_of_b() to jovi_api;
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000000a0', 'role', 'authenticated')::text, true);
set local role jovi_api;
create temp table returning_of_b as select isolation_test.returning_of_b() as answer;
reset role;
select is((select answer from returning_of_b), 'not_found not_found',
  'Given an owner of business A, when they ask for customers who come back to business B, then both answer not_found');

-- B463: money to act on in another business is no business at all.
create function isolation_test.money_of_b() returns text language plpgsql as $$
begin
  return analytics.money_to_act_on('00000000-0000-0000-0000-00000000000b', 10) ->> 'outcome';
exception when undefined_function then return 'missing';
end
$$;
grant execute on function isolation_test.money_of_b() to jovi_api;
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000000a0', 'role', 'authenticated')::text, true);
set local role jovi_api;
create temp table money_of_b as select isolation_test.money_of_b() as answer;
reset role;
select is((select answer from money_of_b), 'not_found',
  'Given an owner of business A, when they ask for money to act on in business B, then the answer is not_found');

-- B459: a person's own pay in another business is no business at all.
create function isolation_test.own_pay_of_b() returns text language plpgsql as $$
begin
  return concat(analytics.own_month('00000000-0000-0000-0000-00000000000b', null) ->> 'outcome', ' ',
                analytics.own_week('00000000-0000-0000-0000-00000000000b', null) ->> 'outcome');
exception when undefined_function then return 'missing';
end
$$;
grant execute on function isolation_test.own_pay_of_b() to jovi_api;
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000000a0', 'role', 'authenticated')::text, true);
set local role jovi_api;
create temp table own_pay_of_b as select isolation_test.own_pay_of_b() as answer;
reset role;
select is((select answer from own_pay_of_b), 'not_found not_found',
  'Given an owner of business A, when they ask for their own month and week in business B, then both answer not_found');

-- Last: the write attempt keeps whatever it managed to change. Today every write ends in
-- insufficient_privilege (the grants line above proves why). To see this check fail, add in a
-- scratch copy: grant delete (or update) on identity.roles to authenticated, plus a delete (or
-- update) policy `using (true)` on it. Both go red, checked 2026-12-13.
create temp table b_rows_before as
  select tbl, n from isolation_test.rows_seen() where business = '00000000-0000-0000-0000-00000000000b';
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000000a0',
  'business_id', '00000000-0000-0000-0000-00000000000a',
  'permissions', (select json_agg(key) from identity.permissions))::text, true);
-- Turns off key checks and triggers, so only grants and policies decide. Otherwise a key
-- between tables (roles <- memberships) stops a delete that a loose policy let through.
set local session_replication_role = replica;
set local role authenticated;
create temp table write_leaks as
  select isolation_test.foreign_writes('00000000-0000-0000-0000-00000000000a') as tables;
reset role;
set local session_replication_role = origin;
-- Also compares B's rows as the database owner, in case a write slipped past the row counts.
select is(
  (select tables from write_leaks) || (select coalesce(array_agg(tbl order by tbl), '{}') from (
     (select tbl, n from b_rows_before
      except
      select tbl, n from isolation_test.rows_seen() where business = '00000000-0000-0000-0000-00000000000b')
     union
     (select tbl, n from isolation_test.rows_seen() where business = '00000000-0000-0000-0000-00000000000b'
      except
      select tbl, n from b_rows_before)) d),
  '{}'::text[],
  'Given an owner of business A with their token, when they update or delete rows of business B in every business table, then no row changes'
);

select * from finish();
rollback;
