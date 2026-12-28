-- B176 acceptance: hot queries read their table through an index on seeded data.
-- Spec: agent-os/specs/2026-12-15-1110-db-ci-check
-- 20 businesses, each with 5 techs and 500 jobs, 500 ledger entries and 500 notifications.
-- Plans are read as the table owner (the shape a security definer function runs). All rolls back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(24);

create schema hot_test;

-- How the plan reads `schema.table`: the name of each index of that table it uses, plus the
-- node type of any read not through an index (`Seq Scan`). Sorted, no repeats; empty when the
-- plan never reads the table. Each query below must read only through the one index named for
-- it: other indexes that start with business_id would also avoid a Seq Scan, so "any index"
-- would pass even with the query's own index dropped.
-- The checks name exact indexes, so a planner change can move a plan: if these fail after a
-- Postgres major upgrade on the CI runner (or locally), recheck each plan with EXPLAIN before
-- changing an expected index name or adding one.
create function hot_test.reads(query text, schema_name text, table_name text) returns text[]
language plpgsql as $$
declare
  plan json;
begin
  execute 'explain (format json, verbose) ' || query into plan;
  return (
    with recursive nodes(node) as (
      select plan -> 0 -> 'Plan'
      union all
      select child from nodes, json_array_elements(coalesce(node -> 'Plans', '[]')) child
    )
    select coalesce(array_agg(distinct r order by r), '{}') from (
      select node ->> 'Node Type' as r from nodes
       where node ->> 'Schema' = schema_name and node ->> 'Relation Name' = table_name
         and node ->> 'Node Type' not in ('Index Scan', 'Index Only Scan', 'Bitmap Heap Scan')
      union all
      select i.relname::text from nodes
        join pg_class i on i.relname = node ->> 'Index Name'
        join pg_index x on x.indexrelid = i.oid
       where x.indrelid = format('%I.%I', schema_name, table_name)::regclass
    ) reads);
end
$$;

-- Seed without triggers and key checks, so it is fast (precedent: business_isolation.sql).
set local session_replication_role = replica;

create temp table seed_people as
  select b, t,
         md5('business ' || b)::uuid as business_id,
         md5('tech ' || b || ' ' || t)::uuid as tech_id
    from generate_series(1, 20) b, generate_series(1, 5) t;

insert into identity.businesses (id, name, time_zone)
  select distinct business_id, 'Business ' || b, 'America/New_York' from seed_people;

insert into identity.users (id, phone)
  select tech_id, '+1555' || lpad((b * 10 + t)::text, 7, '0') from seed_people;

-- About 1.5 years of one business: most jobs done, one in ten still open.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, address, scheduled_at,
                       created_by, created_at, tech_id, number, duration_minutes, closed_at)
  select md5('job ' || p.b || ' ' || p.t || ' ' || n)::uuid, p.business_id,
         md5('customer ' || p.b || ' ' || n)::uuid, md5('job type ' || p.b)::uuid,
         case when n % 10 = 0 then 'accepted' when n % 10 = 1 then 'new' else 'done' end,
         n || ' Main St', now() - (n || ' days')::interval,
         p.tech_id, now() - (n || ' days')::interval, p.tech_id, 1000 + (p.t - 1) * 100 + n, 60,
         case when n % 10 > 1 then now() - (n || ' days')::interval end
    from seed_people p, generate_series(1, 100) n;

insert into ledger.entries (business_id, tech_id, job_id, kind, cents, created_at)
  select p.business_id, p.tech_id, md5('job ' || p.b || ' ' || p.t || ' ' || n)::uuid, 'job',
         n * 100, now() - (n || ' days')::interval
    from seed_people p, generate_series(1, 100) n;

-- B564: one invoice per job, most of them paid or replaced; 4 of a tech's 100 are still unpaid.
insert into documents.invoices (business_id, job_id, number, version, status, tax_basis_points,
                                subtotal_cents, tax_cents, total_cents, created_by, sent_at,
                                business_name, paid_at, paid_by, payment_method)
  select p.business_id, md5('job ' || p.b || ' ' || p.t || ' ' || n)::uuid,
         1000 + (p.t - 1) * 100 + n, 1, s.status, 0, n * 100, 0, n * 100, p.tech_id, now(),
         'Business ' || p.b, case when s.status = 'paid' then now() end,
         case when s.status = 'paid' then p.tech_id end, case when s.status = 'paid' then 'cash' end
    from seed_people p, generate_series(1, 100) n,
         lateral (select case when n % 25 = 0 then 'sent' when n % 10 = 1 then 'replaced'
                              else 'paid' end) s(status);

-- B375: the older four in five are settled, for the read of ledger.open_balances.
insert into ledger.settlement_entries (business_id, settlement_id, entry_id)
  select e.business_id, md5('settlement ' || e.tech_id)::uuid, e.id
    from ledger.entries e where e.cents > 2000;

insert into messaging.notifications (business_id, user_id, category, job_id, created_at)
  select p.business_id, p.tech_id, 'job_changed', md5('job ' || p.b || ' ' || p.t || ' ' || n)::uuid,
         now() - (n || ' hours')::interval
    from seed_people p, generate_series(1, 100) n;

-- B206: one fix request per job, one in five answered, for the two foreign key reads below.
insert into ledger.fix_requests (business_id, job_id, tech_id, reason, created_at, answered_at,
                                 answered_entry_id)
  select p.business_id, md5('job ' || p.b || ' ' || p.t || ' ' || n)::uuid, p.tech_id,
         'wrong_price', now() - (n || ' days')::interval,
         case when n % 5 = 0 then now() end,
         case when n % 5 = 0 then md5('entry ' || p.b || ' ' || p.t || ' ' || n)::uuid end
    from seed_people p, generate_series(1, 100) n;

-- B73: 10 phones per tech (the cap), for the read of messaging.push_tokens_of.
insert into messaging.push_tokens (user_id, token, updated_at)
  select p.tech_id, 'ExponentPushToken[hot-' || p.b || '-' || p.t || '-' || n || ']',
         now() - (n || ' days')::interval
    from seed_people p, generate_series(1, 10) n;
-- B512: the session of each phone. Dynamic, so a missing column fails its own check below.
insert into auth.sessions (id, user_id) select md5(token)::uuid, user_id from messaging.push_tokens;
-- Supabase's own index, not in our stub: the stub is part of the backup image, whose tag would change.
create index if not exists sessions_user_id_idx on auth.sessions (user_id);
-- And 100 other log ins per tech: in a small table a Seq Scan is the right plan.
insert into auth.sessions (user_id) select p.tech_id from seed_people p, generate_series(1, 100);
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'messaging' and table_name = 'push_tokens'
                and column_name = 'session_id') then
    execute 'update messaging.push_tokens set session_id = md5(token)::uuid';
  end if;
end
$$;

-- B177: one summary row per business, month, tech and job type, 18 months. Dynamic, so a
-- missing table fails its own check below, not the whole file.
do $$
begin
  if to_regclass('analytics.monthly_stats') is not null then
    execute $q$insert into analytics.monthly_stats (business_id, month, tech_id, job_type_id, jobs_done,
                 jobs_canceled, revenue_cents, tech_share_cents, business_share_cents,
                 parts_business_cents, parts_tech_cents)
               select p.business_id, (date '2025-07-01' + make_interval(months => m))::date, p.tech_id,
                      md5('job type ' || p.b)::uuid, 9, 1, 90000, 36000, 54000, 500, 200
                 from seed_people p, generate_series(0, 17) m$q$;
  end if;
end
$$;

-- B358: a business signed up two years ago, then logged 1000 job and ledger rows and one
-- of each probed table, so a read by (business_id, occurred_at) would walk them all.
update identity.businesses set created_at = now() - interval '2 years'
 where id in (select business_id from seed_people);

insert into audit.log (business_id, action, table_name, row_id, changed_columns, occurred_at)
  select p.business_id, t.name || '.update', t.name,
         md5(t.name || ' ' || p.b || ' ' || p.t || ' ' || n)::uuid, '{status}',
         now() - (n || ' hours')::interval
    from seed_people p, generate_series(1, 100) n,
         (values ('jobs.jobs'), ('ledger.entries')) t(name);

insert into audit.log (business_id, action, table_name, row_id, changed_columns, occurred_at)
  select s.business_id, t.action, t.name, md5(t.name || ' ' || s.b)::uuid, t.columns,
         now() - interval '1 year'
    from (select distinct b, business_id from seed_people) s,
         (values ('identity.businesses.update', 'identity.businesses', '{default_tech_percent}'::text[]),
                 ('identity.memberships.update', 'identity.memberships', '{tech_percent}'::text[]),
                 ('jobs.job_types.update', 'jobs.job_types', '{name}'::text[])) t(action, name, columns);

-- B653: each tech is offered the 100 jobs of tech 1 by link; 4 of a tech's 100 still wait.
insert into dispatch.job_offers (id, business_id, job_id, tech_id, sent_by, answer, answered_at)
  select md5('offer ' || p.b || ' ' || p.t || ' ' || n)::uuid, p.business_id,
         md5('job ' || p.b || ' 1 ' || n)::uuid, p.tech_id, p.tech_id,
         case when n > 4 then 'taken' end, case when n > 4 then now() end
    from seed_people p, generate_series(1, 100) n;
insert into dispatch.job_links (business_id, job_id, offer_id, tech_id, tech_percent, token_hash, made_by,
                                ends_at, ended_at, end_reason)
  select o.business_id, o.job_id, o.id, o.tech_id, 40, sha256(o.id::text::bytea), o.sent_by,
         now() + interval '1 day', o.answered_at, case when o.answer = 'taken' then 'stopped' end
    from dispatch.job_offers o;

-- B663: every job had an open link, one in 25 still works; two people asked on each.
do $$
begin
  if to_regclass('dispatch.link_asks') is not null then
    execute $q$insert into dispatch.open_links (id, business_id, job_id, tech_percent, token_hash, made_by, ends_at,
                                                ended_at, end_reason)
      select md5('open link ' || j.id)::uuid, j.business_id, j.id, 40, sha256(j.id::text::bytea), j.created_by,
             now() + interval '1 day', case when j.number % 25 > 0 then now() end,
             case when j.number % 25 > 0 then 'stopped' end
        from jobs.jobs j$q$;
    execute $q$insert into dispatch.link_asks (business_id, open_link_id, name, phone, cookie_hash)
      select l.business_id, l.id, 'Sam', '+1555663000' || n, sha256(convert_to(l.id || ' ' || n, 'UTF8'))
        from dispatch.open_links l, generate_series(1, 2) n$q$;
    execute 'analyze dispatch.open_links';
    execute 'analyze dispatch.link_asks';
  end if;
end
$$;

set local session_replication_role = origin;
do $$
begin
  if to_regclass('analytics.monthly_stats') is not null then
    execute 'analyze analytics.monthly_stats';
  end if;
end
$$;
analyze jobs.jobs;
analyze ledger.entries;
analyze documents.invoices;
analyze ledger.settlement_entries;
analyze messaging.notifications;
analyze ledger.fix_requests;
analyze messaging.push_tokens;
analyze auth.sessions;
analyze audit.log;
analyze identity.businesses;
analyze dispatch.job_offers;
analyze dispatch.job_links;

-- Business 7 and its tech 3 stand for one owner and one tech.
select is(
  hot_test.reads(format(
    $q$select * from jobs.jobs
        where business_id = %L and deleted_at is null and status not in ('done', 'canceled')$q$,
    md5('business 7')::uuid), 'jobs', 'jobs'),
  '{jobs_business_open}'::text[],
  'Given seeded jobs, when the owner board query is planned, then it reads `jobs.jobs` through an index, with no Seq Scan'
);

select is(
  hot_test.reads(format(
    $q$select * from jobs.jobs
        where business_id = %L and tech_id = %L and deleted_at is null
        order by jobs.job_start(scheduled_at, created_at) desc limit 50$q$,
    md5('business 7')::uuid, md5('tech 7 3')::uuid), 'jobs', 'jobs'),
  '{jobs_business_tech_start}'::text[],
  'Given seeded jobs, when the tech jobs query is planned, then it reads `jobs.jobs` through an index, with no Seq Scan'
);

select is(
  hot_test.reads(format(
    $q$select * from ledger.entries where business_id = %L and tech_id = %L$q$,
    md5('business 7')::uuid, md5('tech 7 3')::uuid), 'ledger', 'entries'),
  '{entries_business_tech}'::text[],
  'Given seeded ledger entries, when the tech balance query is planned, then it reads `ledger.entries` through an index, with no Seq Scan'
);

-- B375: the body of ledger.open_balances, read on every load of the owner's home. It reads every
-- entry of one business, so any index led by business_id serves it the same: the check names their
-- shared start, not one of them.
select ok(
  hot_test.reads(q, 'ledger', 'entries')::text ~ '^{entries_business_[a-z_]+}$'
  and hot_test.reads(q, 'ledger', 'settlement_entries')::text ~ '^{settlement_entries_business_[a-z_]+}$',
  'Given seeded entries, most of them settled, when the read of `ledger.open_balances` is planned, then it reads both ledger tables only through an index led by `business_id`, with no Seq Scan'
) from (select format(
    $q$select e.tech_id, sum(e.cents)::bigint, count(distinct e.job_id)::integer
         from ledger.entries e
        where e.business_id = %1$L
          and not exists (select 1 from ledger.settlement_entries se
                           where se.business_id = %1$L and se.entry_id = e.id)
        group by e.tech_id
       having sum(e.cents) <> 0$q$, md5('business 7')::uuid)) x(q);

select is(
  hot_test.reads(format(
    $q$select * from messaging.notifications where user_id = %L
        order by created_at desc, id desc limit 50$q$,
    md5('tech 7 3')::uuid), 'messaging', 'notifications'),
  '{notifications_user_newest}'::text[],
  'Given seeded notifications, when the inbox query is planned, then it reads `messaging.notifications` through an index, with no Seq Scan'
);

-- B464: the body of jobs.done_by_customer, for a month's page and for the call again list. It reads
-- nearly every job of one business, so as with ledger.open_balances above, any index led by
-- business_id serves it the same.
select ok(
  hot_test.reads(format(q, md5('business 7')::uuid, now() - interval '20 days'), 'jobs', 'jobs')::text
    ~ '^{jobs_business_[a-z_]+}$'
  and hot_test.reads(format(q, md5('business 7')::uuid, 'infinity'), 'jobs', 'jobs')::text
    ~ '^{jobs_business_[a-z_]+}$',
  'Given seeded jobs, when the read of `jobs.done_by_customer` is planned, then it reads `jobs.jobs` only through an index led by `business_id`, with no Seq Scan'
) from (values (
    $q$select j.id, j.customer_id, j.tech_id, j.job_type_id, j.closed_at, j.amount_cents
         from jobs.jobs j
        where j.business_id = %L and j.deleted_at is null and j.status = 'done'
          and j.closed_at < %L$q$)) x(q);

-- B206: the foreign key reads on `ledger.fix_requests` (a job's or an entry's delete or check)
-- read through the B176 indexes now that their older copies are dropped.
select is(
  hot_test.reads(format(
    $q$select * from ledger.fix_requests where business_id = %L and job_id = %L$q$,
    md5('business 7')::uuid, md5('job 7 3 10')::uuid), 'ledger', 'fix_requests')
  || hot_test.reads(format(
    $q$select * from ledger.fix_requests where answered_entry_id = %L$q$,
    md5('entry 7 3 10')::uuid), 'ledger', 'fix_requests'),
  '{fix_requests_business_job,fix_requests_answered_entry_all}'::text[],
  'Given the drops, when the hot query plans run, then each still reads through its named index'
);

-- B177: the month read of analytics.stats_numbers, for the business (tech null) and one tech.
select is(
  case when to_regclass('analytics.monthly_stats') is null then '{analytics.monthly_stats missing}'::text[]
  else hot_test.reads(format(
    $q$select * from analytics.monthly_stats where business_id = %L and month = %L$q$,
    md5('business 7')::uuid, '2026-08-01'), 'analytics', 'monthly_stats')
  || hot_test.reads(format(
    $q$select * from analytics.monthly_stats where business_id = %L and month = %L and tech_id = %L$q$,
    md5('business 7')::uuid, '2026-08-01', md5('tech 7 3')::uuid), 'analytics', 'monthly_stats') end,
  '{monthly_stats_key,monthly_stats_key}'::text[],
  'Given seeded data, when the month read of `analytics.stats_numbers` is planned, then it reads `analytics.monthly_stats` only through `monthly_stats_key`'
);

-- B73, B512: the body of messaging.push_tokens_of, the read before every push. Keep both the same.
create function hot_test.push_tokens_reads(schema_name text, table_name text) returns text[]
language plpgsql as $$
begin
  return hot_test.reads(format(
    $q$select coalesce(array_agg(p.token order by p.updated_at desc, p.id desc), '{}')
         from messaging.push_tokens p
         join identity.users u on u.id = p.user_id and u.deleted_at is null
        where p.user_id = %L
          and exists (select 1 from auth.sessions s
                       where s.user_id = p.user_id
                         and (p.session_id is null or s.id = p.session_id)
                         and (s.not_after is null or s.not_after > now()))$q$,
    md5('tech 7 3')::uuid), schema_name, table_name);
exception when undefined_column then
  return '{messaging.push_tokens.session_id missing}';
end
$$;
select is(
  hot_test.push_tokens_reads('messaging', 'push_tokens'),
  '{push_tokens_user_updated}'::text[],
  'Given seeded push tokens, when the read of `messaging.push_tokens_of` is planned, then it reads `messaging.push_tokens` only through `push_tokens_user_updated`'
);
select is(
  hot_test.push_tokens_reads('auth', 'sessions'),
  '{sessions_user_id_idx}'::text[],
  'Given seeded push tokens, when the read of `messaging.push_tokens_of` is planned, then it reads `auth.sessions` only through the person''s index'
);

-- B358: the two audit.log probes of analytics.get_started, as written in their functions.
select is(
  hot_test.reads(format(
    $q$select exists (select 1 from audit.log l
                join identity.businesses b on b.id = l.business_id
               where l.business_id = %L
                 and l.occurred_at > b.created_at
                 and l.table_name in ('identity.businesses', 'identity.memberships')
                 and l.action in ('identity.businesses.update', 'identity.memberships.update')
                 and case l.table_name
                       when 'identity.businesses' then 'default_tech_percent' = any (l.changed_columns)
                       else 'tech_percent' = any (l.changed_columns)
                            and not 'active' = any (l.changed_columns)
                     end)$q$,
    md5('business 7')::uuid), 'audit', 'log'),
  '{log_business_table}'::text[],
  'Given seeded audit log rows, when the `split_saved` probe of `identity.get_started_signals` is planned, then it reads `audit.log` only through `log_business_table`'
);

select is(
  hot_test.reads(format(
    $q$select exists (select 1 from audit.log l
                join identity.businesses b on b.id = l.business_id
               where l.business_id = %L
                 and l.table_name = 'jobs.job_types'
                 and l.occurred_at > b.created_at
                 and not (l.action = 'jobs.job_types.insert' and l.after ->> 'trade_pack' is not null))$q$,
    md5('business 7')::uuid), 'audit', 'log'),
  '{log_business_table}'::text[],
  'Given seeded audit log rows, when the `job_types_saved` probe of `jobs.get_started_signals` is planned, then it reads `audit.log` only through `log_business_table`'
);

-- B564: the body of documents.unpaid_invoices, for one business and for all of a caller's. Keep the same.
select is(
  hot_test.reads(format(q, array[md5('business 7')::uuid]), 'documents', 'invoices')
  || hot_test.reads(format(q, array[md5('business 7')::uuid, md5('business 8')::uuid]), 'documents', 'invoices'),
  '{invoices_one_unpaid,invoices_one_unpaid}'::text[],
  'Given 20 businesses with 500 jobs each and mostly paid invoices, when the unpaid read is planned, then `documents.invoices` is read only through `invoices_one_unpaid`'
) from (values (
    $q$select i.business_id, i.job_id, i.id, i.number, i.total_cents from documents.invoices i
        where i.business_id = any (%L::uuid[]) and i.status = 'sent' and i.deleted_at is null$q$)) x(q);

-- B590: jobs.unpaid_waiting itself, run as a person with job.close, not a copy of its body: what it read
-- of documents.invoices in this transaction. Until it exists this check fails alone.
create function hot_test.waiting_reads(business uuid) returns text language plpgsql as $$
declare
  invoices constant regclass := 'documents.invoices';
  whole bigint := pg_stat_get_xact_numscans(invoices);
  by_index bigint;
begin
  select sum(pg_stat_get_xact_numscans(x.indexrelid)) into by_index from pg_index x where x.indrelid = invoices;
  execute 'select jobs.unpaid_waiting($1, now())' using business;
  return format('Seq Scan %s, by index %s', pg_stat_get_xact_numscans(invoices) - whole,
                (select sum(pg_stat_get_xact_numscans(x.indexrelid)) > by_index from pg_index x
                  where x.indrelid = invoices));
exception when undefined_function then
  return 'jobs.unpaid_waiting is missing';
end
$$;
set local session_replication_role = replica;
insert into identity.roles (id, business_id, key, name)
  values (md5('role 7')::uuid, md5('business 7')::uuid, 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select md5('business 7')::uuid, md5('role 7')::uuid, k from unnest(array['job.view_all', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id)
  values (md5('business 7')::uuid, md5('tech 7 3')::uuid, md5('role 7')::uuid);
set local session_replication_role = origin;
select set_config('request.jwt.claims',
  json_build_object('sub', md5('tech 7 3')::uuid, 'role', 'authenticated')::text, true);
select is(
  hot_test.waiting_reads(md5('business 7')::uuid),
  'Seq Scan 0, by index t',
  'Given 20 businesses with 500 jobs each and mostly paid invoices, when the waiting read is planned, then `documents.invoices` is read only by index'
);

-- B580: jobs.customer_last_start itself, not a copy of its body: which indexes of jobs.jobs it read
-- in this transaction. Until it exists this check fails alone. The start shown needs the time zone (B627), so
-- no index holds its order: the planner takes either index that starts from the customer.
create function hot_test.last_start_reads(business uuid, ids uuid[]) returns text language plpgsql as $$
declare
  jobs_table constant regclass := 'jobs.jobs';
  whole bigint := pg_stat_get_xact_numscans(jobs_table);
  before jsonb;
begin
  select jsonb_object_agg(x.indexrelid, pg_stat_get_xact_numscans(x.indexrelid)) into before
    from pg_index x where x.indrelid = jobs_table;
  execute 'select count(*) from jobs.customer_last_start($1, $2)' using business, ids;
  return format('Seq Scan %s, indexes %s', pg_stat_get_xact_numscans(jobs_table) - whole,
    (select string_agg(c.relname, ',' order by c.relname) from pg_index x
       join pg_class c on c.oid = x.indexrelid
      where x.indrelid = jobs_table
        and pg_stat_get_xact_numscans(x.indexrelid) > (before ->> x.indexrelid::text)::bigint));
exception when undefined_function then
  return 'jobs.customer_last_start is missing';
end
$$;
analyze jobs.jobs;
select matches(
  hot_test.last_start_reads(md5('business 7')::uuid,
    array(select md5('customer 7 ' || n)::uuid from generate_series(1, 100) n)),
  '^Seq Scan 0, indexes (jobs_customer_start|jobs_business_customer)$',
  'Given seeded jobs, when the read of `jobs.customer_last_start` is planned, then it reads `jobs.jobs` only through one index of a customer''s jobs (`jobs_customer_start` or `jobs_business_customer`)'
);

-- B883: jobs.matching_jobs itself, for one day of one business: which indexes of jobs.jobs it read.
create function hot_test.day_reads(business uuid) returns text language plpgsql as $$
declare
  jobs_table constant regclass := 'jobs.jobs';
  whole bigint := pg_stat_get_xact_numscans(jobs_table);
  before jsonb;
begin
  select jsonb_object_agg(x.indexrelid, pg_stat_get_xact_numscans(x.indexrelid)) into before
    from pg_index x where x.indrelid = jobs_table;
  perform count(*) from jobs.matching_jobs(business, null, null, null, null, null, null, null, null,
    now() - interval '30 days', now() - interval '29 days', null, null, null, null, null, null, null, null);
  return format('Seq Scan %s, indexes %s', pg_stat_get_xact_numscans(jobs_table) - whole,
    (select string_agg(c.relname, ',' order by c.relname) from pg_index x
       join pg_class c on c.oid = x.indexrelid
      where x.indrelid = jobs_table
        and pg_stat_get_xact_numscans(x.indexrelid) > (before ->> x.indexrelid::text)::bigint));
end
$$;
select is(
  hot_test.day_reads(md5('business 7')::uuid),
  'Seq Scan 0, indexes jobs_business_closed_at,jobs_business_start',
  'Given seeded jobs, when one day of `jobs.matching_jobs` is read, then it reads `jobs.jobs` by the planned start and by the close, never the whole business'
);

-- B653: the bodies of dispatch.open_offers_of and open_offer_tech_ids (their members are in an array
-- from identity.accepter_ids), and the two reads of the timer. Keep the same.
select is(
  hot_test.reads(format(q, 'o.tech_id, o.sent_at'), 'dispatch', t),
  want,
  'Given seeded offers and links, when the read of a job''s open offers is planned, then `dispatch.' || t || '` is read only through its index'
) from (values (
    $q$select %s from dispatch.job_offers o
        where o.business_id = md5('business 7')::uuid and o.job_id = md5('job 7 1 3')::uuid
          and o.answer is null
          and (o.tech_id = any (array[md5('tech 7 3')::uuid])
               or exists (select 1 from dispatch.job_links l
                           where l.offer_id = o.id and l.ended_at is null and l.ends_at > now()))$q$)) x(q),
  (values ('job_offers', '{job_offers_business_job}'::text[]),
          ('job_links', '{job_links_one_working}'::text[])) y(t, want);

select is(
  hot_test.reads($q$select l.business_id, l.job_id from dispatch.job_links l
                     where l.ended_at is null and l.ends_at <= now()
                     order by l.ends_at limit 200$q$, 'dispatch', 'job_links'),
  '{job_links_waiting_end}'::text[],
  'Given seeded links, when the read of `dispatch.end_old_links` is planned, then it reads `dispatch.job_links` only through `job_links_waiting_end`'
);

-- B663: the update of the trigger `jobs.end_open_links` and the timer's read of links past their end.
create function hot_test.open_link_reads(query text) returns text language plpgsql as $$
begin
  return case when 'Seq Scan' = any (hot_test.reads(query, 'dispatch', 'open_links')) then 'Seq Scan'
              when cardinality(hot_test.reads(query, 'dispatch', 'open_links')) > 0 then 'an index' else 'nothing' end;
exception when undefined_table then
  return 'no table';
end
$$;
select is(
  hot_test.open_link_reads($q$select l.id from dispatch.open_links l
    where l.business_id = md5('business 7')::uuid and l.job_id = md5('job 7 1 3')::uuid
      and l.ended_at is null$q$),
  'an index',
  'Given seeded open links, when the read of `dispatch.end_open_links` is planned, then it reads `dispatch.open_links` only through an index'
);
select is(
  hot_test.open_link_reads($q$select l.id from dispatch.open_links l
    where l.ended_at is null and l.ends_at <= now() order by l.ends_at limit 200$q$),
  'an index',
  'Given seeded open links, when the read of `dispatch.tidy_open_links` is planned, then it reads `dispatch.open_links` only through an index'
);

-- B866: read with each open of a job's page (`jobs.next_time_notes_for`).
insert into jobs.next_time_notes (business_id, job_id, body, written_by)
  select p.business_id, md5('job ' || p.b || ' ' || p.t || ' ' || n)::uuid, 'Note ' || n, p.tech_id
    from seed_people p, generate_series(1, 100) n where n % 10 > 1;
analyze jobs.next_time_notes;
select is(
  hot_test.reads(q, 'jobs', 'next_time_notes') || hot_test.reads(q, 'jobs', 'jobs'),
  '{next_time_notes_business_id_job_id_key,jobs_business_customer}'::text[],
  'Given seeded notes, when the read of a customer''s notes for the next visit is planned, then the jobs come by customer and each note by its job'
) from (values ($q$select n.id from jobs.jobs seen
    join jobs.next_time_notes n on n.business_id = seen.business_id and n.job_id = seen.id
   where seen.business_id = md5('business 7')::uuid and seen.customer_id = md5('customer 7 12')::uuid
     and seen.deleted_at is null and n.deleted_at is null$q$)) x(q);

-- B897: read with every open of Today (`jobs.left_today`).
select is(
  hot_test.reads($q$select j.id from jobs.jobs j
   where j.business_id = md5('business 7')::uuid and j.deleted_at is null and j.status <> 'canceled'
     and ((jobs.job_start(j.scheduled_at, j.created_at) >= date_trunc('day', now())
           and jobs.job_start(j.scheduled_at, j.created_at) < date_trunc('day', now()) + interval '1 day')
          or (j.status = 'done' and j.closed_at >= date_trunc('day', now())
              and j.closed_at < date_trunc('day', now()) + interval '1 day'))$q$, 'jobs', 'jobs'),
  '{jobs_business_closed_at,jobs_business_start}'::text[],
  'Given seeded jobs, when the day''s money is planned, then it reads the day by start and by close, not every job'
);

-- B898: read for each open offer with no price (`jobs.offer_money`).
select is(
  hot_test.reads($q$select p.amount_cents from jobs.jobs p
   where p.business_id = md5('business 7')::uuid and p.job_type_id = md5('job type 7')::uuid and p.status = 'done'
     and p.deleted_at is null and p.closed_at >= now() - interval '1 year'
   order by p.closed_at desc limit 20$q$, 'jobs', 'jobs'),
  '{jobs_done_by_type}'::text[],
  'Given seeded jobs, when the last done jobs of a type are planned, then they come by type and close time'
);

select * from finish();
rollback;
