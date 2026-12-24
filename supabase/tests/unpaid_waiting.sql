-- B590 acceptance in the database: which unpaid invoices wait for the owner on Today.
-- Spec: agent-os/specs/2026-12-24-0935-unpaid-needs-you
-- Assumed: jobs.unpaid_waiting(business, at) answers {invoices, total_cents}, or null when none wait or
--   without job.close. Marking paid, Undo paid and the whole board: board.routes.db.test.ts in
--   apps/api/src/modules/jobs/adapters/http. Its plan: hot_query_plans.sql.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

create function pg_temp.id(name text) returns uuid language sql immutable as $$
  select md5('b590 ' || name)::uuid
$$;

-- Olive owns every business, one per case, so no case counts another's invoices. Hal the helper only
-- sees every job of `week`. Bob owns only `bobs`.
create temp table shops as select unnest(array['week', 'fresh', 'edge', 'three', 'calm', 'resent',
  'redraft', 'emailed', 'not_done', 'free', 'olives', 'bobs']) as b;
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(p), '+1555590' || n, now()
    from (values ('olive', '0001'), ('hal', '0002'), ('bob', '0003')) x(p, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(p), '+1555590' || n, p
    from (values ('olive', '0001'), ('hal', '0002'), ('bob', '0003')) x(p, n);
insert into identity.businesses (id, name, time_zone) select pg_temp.id(b), b, 'America/New_York' from shops;
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id(b || 'owner'), pg_temp.id(b), 'owner', 'Owner' from shops
  union all select pg_temp.id('helper'), pg_temp.id('week'), 'helper', 'Helper';
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(b || 'owner'), key from identity.permissions, shops
  union all select pg_temp.id('week'), pg_temp.id('helper'), 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.id(b), pg_temp.id(case b when 'bobs' then 'bob' else 'olive' end), pg_temp.id(b || 'owner') from shops
  union all select pg_temp.id('week'), pg_temp.id('hal'), pg_temp.id('helper');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  select pg_temp.id(b || 'type'), pg_temp.id(b), 'rekey', 'Rekey', 'key', 30 from shops;
insert into customers.customers (id, business_id, phone, name, last_address, job_count)
  select pg_temp.id(b || 'cust'), pg_temp.id(b), '+15551590001', 'Grace', '7 Cedar Ct', 1 from shops;

-- Rows are written as they stand, triggers and keys off.
set local session_replication_role = replica;

create function pg_temp.job(b text, tag text, status text default 'done', gone boolean default false)
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at, status, status_changed_at, closed_at, closed_by, cancel_reason,
                         amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                         business_share_cents, number, duration_minutes, deleted_at)
  select pg_temp.id(b || tag), pg_temp.id(b), pg_temp.id(b || 'cust'), pg_temp.id(b || 'type'), '7 Cedar Ct',
         pg_temp.id('olive'), '2026-11-01 15:00Z', '2026-11-02 15:00Z', job.status, '2026-11-02 16:00Z',
         case when job.status <> 'accepted' then '2026-11-02 16:00Z'::timestamptz end,
         case when job.status <> 'accepted' then pg_temp.id('olive') end,
         case when job.status = 'canceled' then 'Customer canceled' end,
         d.amount, d.method, d.paid_to, d.percent, d.tech, d.amount,
         (select count(*) + 1001 from jobs.jobs), 30, case when job.gone then now() end
    from (select 100 amount, 'cash' method, 'business' paid_to, 0 percent, 0 tech where job.status = 'done'
          union all select null, null, null, null, null where job.status <> 'done') d
$$;

-- Today is Friday 2026-12-18 in New York (UTC-5). This many business days before it, noon by default.
create function pg_temp.ago(days integer, at time default '12:00') returns timestamptz language sql as $$
  select ((date '2026-12-18' - days) + at) at time zone 'America/New_York'
$$;

create function pg_temp.invoice(b text, tag text, sent timestamptz, subtotal bigint, tax bigint default 0,
                                status text default 'sent', version integer default 1)
returns void language sql as $$
  insert into documents.invoices (id, business_id, job_id, number, version, previous_version_id, status,
                                  tax_basis_points, subtotal_cents, tax_cents, total_cents, created_by,
                                  sent_at, business_name, paid_at, paid_by, payment_method)
  values (gen_random_uuid(), pg_temp.id(b), pg_temp.id(b || tag),
          1000 + abs(hashtext(b || tag)) % 1000000, version,
          case when version > 1 then gen_random_uuid() end, status, case when tax > 0 then 825 else 0 end,
          subtotal, tax, subtotal + tax, pg_temp.id('olive'),
          case when status <> 'draft' then sent end, case when status <> 'draft' then 'Key Pro' end,
          case when status = 'paid' then now() end, case when status = 'paid' then pg_temp.id('olive') end,
          case when status = 'paid' then 'cash' end)
$$;

select pg_temp.job('week', 'a'), pg_temp.invoice('week', 'a', pg_temp.ago(8), 9500, 784);
select pg_temp.job('fresh', 'a'), pg_temp.invoice('fresh', 'a', pg_temp.ago(7), 9500);
select pg_temp.job('fresh', 'b'), pg_temp.invoice('fresh', 'b', pg_temp.ago(0), 9500);
select pg_temp.job('edge', 'a'), pg_temp.invoice('edge', 'a', pg_temp.ago(8, '23:30'), 9500);
select pg_temp.job('three', 'a'), pg_temp.invoice('three', 'a', pg_temp.ago(8), 9500);
select pg_temp.job('three', 'b'), pg_temp.invoice('three', 'b', pg_temp.ago(30), 9500, 784);
select pg_temp.job('three', 'c'), pg_temp.invoice('three', 'c', pg_temp.ago(1), 5000);
select pg_temp.job('calm', 'none');
select pg_temp.job('calm', 'draft'), pg_temp.invoice('calm', 'draft', null, 9500, 0, 'draft');
select pg_temp.job('calm', 'paid'), pg_temp.invoice('calm', 'paid', pg_temp.ago(10), 9500, 0, 'paid');
select pg_temp.job('resent', 'a'), pg_temp.invoice('resent', 'a', pg_temp.ago(10), 9500, 0, 'replaced'),
       pg_temp.invoice('resent', 'a', pg_temp.ago(0), 9900, 0, 'sent', 2);
select pg_temp.job('redraft', 'a'), pg_temp.invoice('redraft', 'a', pg_temp.ago(10), 9500),
       pg_temp.invoice('redraft', 'a', null, 9900, 0, 'draft', 2);
select pg_temp.job('emailed', 'a'), pg_temp.invoice('emailed', 'a', pg_temp.ago(8), 9500);
select pg_temp.job('not_done', 'open', 'accepted'), pg_temp.invoice('not_done', 'open', pg_temp.ago(10), 100);
select pg_temp.job('not_done', 'off', 'canceled'), pg_temp.invoice('not_done', 'off', pg_temp.ago(10), 200);
select pg_temp.job('not_done', 'gone', 'done', true), pg_temp.invoice('not_done', 'gone', pg_temp.ago(10), 400);
select pg_temp.job('free', 'a'), pg_temp.invoice('free', 'a', pg_temp.ago(10), 0);
select pg_temp.job('bobs', 'a'), pg_temp.invoice('bobs', 'a', pg_temp.ago(10), 7700);
set local session_replication_role = origin;

-- What waits in a business at a moment (noon today), as the owner of the database but with a person's
-- claims. Until the function exists each check fails alone, also the ones that expect null.
create function pg_temp.waiting(b text, at timestamptz default pg_temp.ago(0), person text default 'olive')
returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'select jobs.unpaid_waiting($1, $2)' into answer using pg_temp.id(b), at;
  return nullif(answer, 'null');
exception when undefined_function then
  return '"jobs.unpaid_waiting is missing"';
end
$$;

select is(pg_temp.waiting('week'), '{"invoices": 1, "total_cents": 10284}'::jsonb,
  'Given a done job whose invoice was sent 8 days ago, when the board is read, then `unpaid` is 1 invoice and its total with tax');
select is(pg_temp.waiting('fresh'), null::jsonb,
  'Given an invoice sent 7 days ago or today, then `unpaid` is null');
select is(pg_temp.waiting('edge', '2026-12-18 05:00Z'), '{"invoices": 1, "total_cents": 9500}'::jsonb,
  'Given an invoice sent at 11:30 PM business time, when its eighth business day starts, then it counts');
select is(pg_temp.waiting('edge', '2026-12-18 04:59Z'), null::jsonb,
  'Given an invoice sent at 11:30 PM business time, one minute before its eighth business day it does not count');
select is(pg_temp.waiting('three'), '{"invoices": 2, "total_cents": 19784}'::jsonb,
  'Given two waiting invoices of 9500 and 10284 cents and one sent yesterday, then `unpaid` is 2 invoices and 19784');
select is(pg_temp.waiting('calm'), null::jsonb,
  'Given no invoice, only a draft, or a paid one, then `unpaid` is null');
select is(pg_temp.waiting('resent'), null::jsonb,
  'Given a version sent 10 days ago and a newer one sent today, then `unpaid` is null');
select is(pg_temp.waiting('redraft'), '{"invoices": 1, "total_cents": 9500}'::jsonb,
  'Given a version sent 10 days ago and a newer draft, then `unpaid` has the sent version''s total');
-- Resend for real, as Olive: the answer and what waits after it.
select set_config('request.jwt.claims',
  json_build_object('sub', pg_temp.id('olive'), 'role', 'authenticated')::text, true);
create temp table resend as select documents.resend_invoice(business_id, id) ->> 'outcome' as outcome
  from documents.invoices where business_id = pg_temp.id('emailed');
select is(jsonb_build_array((select outcome from resend), pg_temp.waiting('emailed')),
  '["resent", {"invoices": 1, "total_cents": 9500}]'::jsonb,
  'Given an invoice sent 8 days ago, when its email is sent again, then the days do not start again and it still counts');
select is(pg_temp.waiting('not_done'), null::jsonb,
  'Given a waiting invoice whose job is open, canceled or deleted, then it does not count');
select is(pg_temp.waiting('free'), '{"invoices": 1, "total_cents": 0}'::jsonb,
  'Given a waiting invoice of $0.00, then `unpaid` is 1 invoice and 0');

select is(pg_temp.waiting('week', person => 'hal'), null::jsonb,
  'Given `job.view_all` without `job.close`, then `unpaid` is null');
select is(jsonb_build_array(pg_temp.waiting('bobs', person => 'bob'), pg_temp.waiting('olives'), pg_temp.waiting('bobs')),
  '[{"invoices": 1, "total_cents": 7700}, null, null]'::jsonb,
  'Given waiting invoices in business B, when the owner of A asks for A or for B, then the answer is null');
select is(
  (select string_agg(f.name || ': ' || case when p.oid is null then 'missing' else
            (select coalesce(string_agg(r, ',' order by r), 'none')
               from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
              where has_function_privilege(r, p.oid, 'execute')) end, '; ' order by f.name)
     from (values ('documents', 'unpaid_sent'), ('jobs', 'unpaid_waiting')) f(schema, name)
     left join pg_proc p on p.pronamespace = f.schema::regnamespace and p.proname = f.name),
  'unpaid_sent: none; unpaid_waiting: none',
  'Given a signed-in person or `jovi_api` at the database, when they call `jobs.unpaid_waiting` or `documents.unpaid_sent`, then it is refused');

-- Read for real: its ages count from now, so only their order and sums are fixed.
select set_config('request.jwt.claims',
  json_build_object('sub', pg_temp.id('olive'), 'role', 'authenticated')::text, true);
grant usage on schema extensions to jovi_api;
set local role jovi_api;
create temp table to_act_on as select analytics.money_to_act_on(pg_temp.id('three'), 10) as answer;
reset role;
select is(
  (select jsonb_agg(jsonb_build_array(d -> 'invoices', d -> 'total_cents',
                                      (d ->> 'days')::int - (select min((x ->> 'days')::int)
                                         from jsonb_array_elements(answer -> 'unpaid_days') x)) order by n)
     from to_act_on, jsonb_array_elements(answer -> 'unpaid_days') with ordinality l(d, n)),
  '[[1, 5000, 0], [1, 9500, 7], [1, 10284, 29]]'::jsonb,
  'Given `getMoneyToActOn`, then its answer is as before: every unpaid invoice by the day it was sent, also one that does not wait yet');

select * from finish();
rollback;
