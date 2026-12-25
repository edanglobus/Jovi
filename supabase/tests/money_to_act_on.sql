-- B463 acceptance in the database: what is unpaid and how old, and the last sent estimates.
-- Spec: agent-os/specs/2026-12-24-0530-insights-to-act-on
-- Assumed: analytics.money_to_act_on(business, estimates_counted) answers
--   {outcome, time_zone, unpaid_days: [{days, invoices, total_cents}], estimates: [{result, total_cents}]}
--   (days: business days since the send, one item per day; estimates: one per estimate, newest sent first)
--   or {outcome: "not_found"}; without analytics.view_all it raises 42501.
-- Ages, sums and titles: apps/api/src/modules/analytics/domain/money-to-act-on.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

create function pg_temp.id(name text) returns uuid language sql immutable as $$
  select md5('b463 ' || name)::uuid
$$;

-- Olive owns a (unpaid and results), b (three versions, 11 sent) and c (nothing).
-- Mia is a plain member of a and an owner of c: her rights in c open nothing in a.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(p), '+1555463' || n, now()
    from (values ('olive', '0001'), ('mia', '0002')) x(p, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(p), '+1555463' || n, p from (values ('olive', '0001'), ('mia', '0002')) x(p, n);
insert into identity.businesses (id, name, time_zone, default_tech_percent)
  select pg_temp.id(b), b, 'America/New_York', 40 from unnest(array['a', 'b', 'c']) b;
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id(b || 'owner'), pg_temp.id(b), 'owner', 'Owner' from unnest(array['a', 'b', 'c']) b;
insert into identity.roles (id, business_id, key, name)
  values (pg_temp.id('none'), pg_temp.id('a'), 'technician', 'Tech');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(b || 'owner'), key
    from identity.permissions, unnest(array['a', 'b', 'c']) b;
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.id(b), pg_temp.id('olive'), pg_temp.id(b || 'owner') from unnest(array['a', 'b', 'c']) b
  union all select pg_temp.id('a'), pg_temp.id('mia'), pg_temp.id('none')
  union all select pg_temp.id('c'), pg_temp.id('mia'), pg_temp.id('cowner');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  select pg_temp.id(b || 'type'), pg_temp.id(b), 'rekey', 'Rekey', 'key', 30 from unnest(array['a', 'b', 'c']) b;
insert into customers.customers (id, business_id, phone, name, last_address, job_count)
  select pg_temp.id(b || 'cust'), pg_temp.id(b), '+15551463001', 'Grace', '7 Cedar Ct', 1
    from unnest(array['a', 'b', 'c']) b;

-- Rows are written as they stand, triggers and keys off.
set local session_replication_role = replica;

-- A job of a business: open (accepted), done or canceled.
create function pg_temp.job(b text, tag text, status text default 'done', reason text default null)
returns uuid language plpgsql as $$
declare job uuid := pg_temp.id(b || tag);
begin
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at, status, status_changed_at, closed_at, closed_by, cancel_reason,
                         amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                         business_share_cents, number, duration_minutes)
  select job, pg_temp.id(b), pg_temp.id(b || 'cust'), pg_temp.id(b || 'type'), '7 Cedar Ct',
         pg_temp.id('olive'), now() - interval '90 days', now() - interval '89 days', job.status, now(),
         case when job.status <> 'accepted' then now() end,
         case when job.status <> 'accepted' then pg_temp.id('olive') end, job.reason,
         d.amount, d.method, d.paid_to, d.percent, d.tech, d.amount,
         (select count(*) + 1001 from jobs.jobs), 30
    from (select 100 amount, 'cash' method, 'business' paid_to, 0 percent, 0 tech where job.status = 'done'
          union all select null, null, null, null, null where job.status <> 'done') d;
  return job;
end
$$;

-- Noon, business time, this many business days ago.
create function pg_temp.ago(days integer, at time default '12:00') returns timestamptz language sql as $$
  select (((now() at time zone 'America/New_York')::date - days) + at) at time zone 'America/New_York'
$$;

create function pg_temp.invoice(b text, tag text, cents bigint, sent timestamptz, status text default 'sent',
                                version integer default 1) returns void language sql as $$
  insert into documents.invoices (id, business_id, job_id, number, version, previous_version_id, status,
                                  tax_basis_points, subtotal_cents, tax_cents, total_cents, created_by,
                                  sent_at, business_name, paid_at, paid_by, payment_method)
  values (gen_random_uuid(), pg_temp.id(b), pg_temp.id(b || tag),
          1000 + abs(hashtext(b || tag)) % 1000000, version,
          case when version > 1 then gen_random_uuid() end, status, 0, cents, 0, cents, pg_temp.id('olive'),
          case when status <> 'draft' then sent end, case when status <> 'draft' then 'Key Pro' end,
          case when status = 'paid' then now() end, case when status = 'paid' then pg_temp.id('olive') end,
          case when status = 'paid' then 'cash' end)
$$;

-- With no send date, an approved or declined one was decided by hand.
create function pg_temp.estimate(b text, tag text, cents bigint, sent timestamptz, status text default 'sent',
                                 version integer default 1) returns void language sql as $$
  insert into jobs.estimates (id, business_id, job_id, number, version, previous_version_id, status,
                              tax_basis_points, valid_days, subtotal_cents, tax_cents, total_cents,
                              created_by, sent_at, valid_until, decided_at, decided_how, decided_by)
  values (gen_random_uuid(), pg_temp.id(b), pg_temp.id(b || tag),
          1000 + abs(hashtext(b || tag)) % 1000000, version,
          case when version > 1 then gen_random_uuid() end, status, 0, 14, cents, 0, cents, pg_temp.id('olive'),
          case when status <> 'draft' then sent end,
          case when status <> 'draft' then sent + interval '14 days' end,
          case when status in ('approved', 'declined') then now() end,
          case when status in ('approved', 'declined')
               then case when sent is null then 'phone' else 'email_link' end end,
          case when status in ('approved', 'declined') and sent is null then pg_temp.id('olive') end)
$$;

-- Unpaid in a. The cents tell the invoices apart.
select pg_temp.job('a', w) from unnest(array['replaced', 'paid', 'draft', 'undone', 'late', 'twice']) w;
select pg_temp.invoice('a', 'replaced', 11, pg_temp.ago(3), 'replaced');
select pg_temp.invoice('a', 'paid', 22, pg_temp.ago(3), 'paid');
select pg_temp.invoice('a', 'draft', 33, null, 'draft');
select pg_temp.invoice('a', 'undone', 44, pg_temp.ago(40), 'paid');
update documents.invoices
   set status = 'sent', paid_at = null, paid_by = null, payment_method = null,
       paid_undone_at = now(), paid_undone_by = pg_temp.id('olive')
 where total_cents = 44 and business_id = pg_temp.id('a');
select pg_temp.invoice('a', 'late', 55, pg_temp.ago(8, '23:00'));
select pg_temp.invoice('a', 'twice', 66, pg_temp.ago(50), 'replaced');
select pg_temp.invoice('a', 'twice', 77, pg_temp.ago(2), 'sent', 2);

-- Estimates in a. The cents tell them apart, sent newest first in this order.
select pg_temp.job('a', 'e-' || w, s, r)
  from (values ('noanswer-done', 'done', null), ('noanswer-canceled', 'canceled', 'Customer canceled'),
               ('mistake', 'canceled', 'Made by mistake'), ('approved-canceled', 'canceled', 'Price too high'),
               ('expired-open', 'accepted', null), ('newer-draft', 'accepted', null),
               ('draft', 'accepted', null), ('declined-open', 'accepted', null),
               ('declined-done', 'done', null), ('hand-approved', 'accepted', null),
               ('hand-declined', 'accepted', null), ('sent-then-hand', 'accepted', null)) x(w, s, r);
select pg_temp.estimate('a', 'e-noanswer-done', 101, pg_temp.ago(1));
select pg_temp.estimate('a', 'e-noanswer-canceled', 102, pg_temp.ago(2));
select pg_temp.estimate('a', 'e-mistake', 103, pg_temp.ago(3));
select pg_temp.estimate('a', 'e-approved-canceled', 104, pg_temp.ago(4), 'approved');
select pg_temp.estimate('a', 'e-expired-open', 105, pg_temp.ago(60));
select pg_temp.estimate('a', 'e-newer-draft', 106, pg_temp.ago(70));
select pg_temp.estimate('a', 'e-newer-draft', 107, null, 'draft', 2);
select pg_temp.estimate('a', 'e-draft', 108, null, 'draft');
select pg_temp.estimate('a', 'e-declined-open', 109, pg_temp.ago(71), 'declined');
select pg_temp.estimate('a', 'e-declined-done', 110, pg_temp.ago(72), 'declined');
select pg_temp.estimate('a', 'e-hand-approved', 111, null, 'approved');
select pg_temp.estimate('a', 'e-hand-declined', 112, null, 'declined');
select pg_temp.estimate('a', 'e-sent-then-hand', 113, pg_temp.ago(65), 'replaced');
select pg_temp.estimate('a', 'e-sent-then-hand', 114, null, 'approved', 2);

-- b: one job with 3 sent versions, then 10 more jobs; the oldest of the 11 is 999.
select pg_temp.job('b', 'v', 'accepted');
select pg_temp.estimate('b', 'v', 201, pg_temp.ago(9), 'replaced');
select pg_temp.estimate('b', 'v', 202, pg_temp.ago(8), 'replaced', 2);
select pg_temp.estimate('b', 'v', 203, pg_temp.ago(1), 'sent', 3);
select pg_temp.job('b', 'n' || n, 'accepted'), pg_temp.estimate('b', 'n' || n, 300 + n, pg_temp.ago(n + 1))
  from generate_series(1, 9) n;
select pg_temp.job('b', 'oldest', 'accepted');
select pg_temp.estimate('b', 'oldest', 999, pg_temp.ago(30));
select pg_temp.job('b', 'unpaid');
select pg_temp.invoice('b', 'unpaid', 5000, pg_temp.ago(1));

set local session_replication_role = origin;
grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
-- Null for a missing function, so each line fails alone in the red step.
create function pg_temp.asked(b text) returns jsonb language plpgsql as $$
begin
  return analytics.money_to_act_on(pg_temp.id(b), 10);
exception
  when undefined_function then return null;
  when insufficient_privilege then return '{"error": "42501"}';
end
$$;
create temp table read (b text, answer jsonb);
grant all on read to jovi_api;
select pg_temp.as_caller('olive');
insert into read select b, pg_temp.asked(b) from unnest(array['a', 'b', 'c']) b;
select pg_temp.as_caller('mia');
insert into read select 'mia ' || b, pg_temp.asked(b) from unnest(array['a', 'c']) b;
reset role;

-- The unpaid items of a business as [days, invoices, cents], youngest first.
create function pg_temp.unpaid(business text) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_array(x -> 'days', x -> 'invoices', x -> 'total_cents') order by (x ->> 'days')::int)
    from read, jsonb_array_elements(answer -> 'unpaid_days') x where b = business
$$;
create function pg_temp.results(business text) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_array(x -> 'total_cents', x -> 'result') order by n)
    from read, jsonb_array_elements(answer -> 'estimates') with ordinality t(x, n) where b = business
$$;
create function pg_temp.result(cents integer) returns text language sql as $$
  select x ->> 'result' from read, jsonb_array_elements(answer -> 'estimates') x
   where b = 'a' and (x ->> 'total_cents')::int = cents
$$;
-- Whether no unpaid item holds these cents; null (a failure) with no answer.
create function pg_temp.without(cents integer) returns boolean language sql as $$
  select answer -> 'unpaid_days' is not null
         and not jsonb_path_exists(answer -> 'unpaid_days', '$[*] ? (@.total_cents == $c)',
                                   jsonb_build_object('c', cents))
    from read where b = 'a'
$$;

select ok(pg_temp.without(11) and pg_temp.without(22),
  'given an invoice that was replaced or paid, then it is not unpaid');
select ok(pg_temp.without(33), 'given a draft invoice, then it is not unpaid');
select is((select pg_temp.unpaid('a') -> -1), '[40, 1, 44]'::jsonb,
  'given a paid mark that was undone, then the invoice is unpaid again, by the day it was sent');
select is((select jsonb_path_query_first(pg_temp.unpaid('a'), 'strict $[*] ? (@[2] == 55)')), '[8, 1, 55]'::jsonb,
  'given an invoice sent at 11 PM in the business time zone, then its age counts from that day, not the UTC day');
select is(pg_temp.unpaid('a'), '[[2, 1, 77], [8, 1, 55], [40, 1, 44]]'::jsonb,
  'given a new version of an unpaid invoice was sent, then only the new one counts, by the day it was sent');

select ok((select answer -> 'estimates' is not null and pg_temp.result(108) is null from read where b = 'a'),
  'given a draft estimate, then it is not counted');
select is((select jsonb_build_array(jsonb_array_length(answer -> 'estimates'),
                                    jsonb_path_exists(answer -> 'estimates', '$[*] ? (@.total_cents == 999)'))
             from read where b = 'b'),
  '[10, false]'::jsonb,
  'given 11 sent estimates, then the one sent longest ago is not counted');
select is((select jsonb_path_query_array(answer -> 'estimates', '$[*] ? (@.total_cents < 300).total_cents')
             from read where b = 'b'),
  '[203]'::jsonb,
  'given a job whose estimate was sent in 3 versions, then it counts once, with the newest sent version''s total');
select is(pg_temp.result(106), 'waiting', 'given a sent estimate with a newer draft, then the sent one counts');
select is(pg_temp.result(105), 'waiting',
  'given an estimate past its valid until date on an open job, then it is waiting');
select is(jsonb_build_array(pg_temp.result(101), pg_temp.result(102)), '["became_job", "declined"]'::jsonb,
  'given an estimate with no answer, then it became a job when the job is done and is declined when the job was canceled');
select is(pg_temp.results('a'),
  '[[101, "became_job"], [102, "declined"], [104, "became_job"], [105, "waiting"],
    [114, "became_job"], [106, "waiting"], [109, "declined"], [110, "declined"]]'::jsonb,
  'given an estimate with no answer on a job canceled as "Made by mistake", then it is not counted; given an approved estimate on a canceled job, then it is still approved');

select is(pg_temp.result(109), 'declined', 'given a declined estimate on an open job, then it is declined');
select is(pg_temp.result(110), 'declined', 'given a declined estimate on a done job, then it is still declined');
select ok((select answer -> 'estimates' is not null and pg_temp.result(111) is null and pg_temp.result(112) is null
             from read where b = 'a'),
  'given an estimate approved or declined by hand that was never sent, then it is not counted');
-- 105 was sent 60 days ago, 114's job 65 and 106 70.
select is((select jsonb_path_query_array(answer -> 'estimates', '$[*] ? (@.total_cents >= 105 && @.total_cents <= 107 || @.total_cents >= 113).total_cents')
             from read where b = 'a'),
  '[105, 114, 106]'::jsonb,
  'given a sent estimate whose new version was approved by hand without a send, then it counts once, approved, by the day of the last send');
select is((select jsonb_object_agg(b, coalesce(answer -> 'error', answer -> 'outcome')) from read where b like 'mia %'),
  '{"mia a": "42501", "mia c": "ok"}'::jsonb,
  'given a plain member of one business who owns another, then only the one they own answers');

create function pg_temp.runs(role text, fn text) returns boolean language sql as $$
  select has_function_privilege(role, to_regprocedure(fn), 'execute')
$$;
select ok(coalesce(pg_temp.runs('jovi_api', 'analytics.money_to_act_on(uuid,integer)'), false)
          and (select bool_and(coalesce(not pg_temp.runs(r, 'analytics.money_to_act_on(uuid,integer)'), false))
                 from unnest(array['authenticated', 'anon', 'service_role']) r)
          and (select bool_and(coalesce(not pg_temp.runs(r, f), false))
                 from unnest(array['jovi_api', 'authenticated', 'anon', 'service_role']) r,
                      unnest(array['documents.unpaid_sent(uuid)', 'jobs.last_estimates(uuid,integer)']) f),
  'given the database, then only `jovi_api` can run `analytics.money_to_act_on`, and no role can run the two doors');
-- Spec: agent-os/specs/2026-12-25-1830-web-estimate-waiting (B594): the Jobs table joins the door on job_id.
select is(
  (select jsonb_agg(jsonb_build_array(
            pg_get_function_result(p.oid) ~ '\mjob_id uuid\M',
            (select count(*) from unnest(array['jovi_api', 'authenticated', 'anon', 'service_role']) r
              where has_function_privilege(r, p.oid, 'execute'))))
     from pg_proc p where p.pronamespace = 'jobs'::regnamespace and p.proname = 'last_estimates'),
  '[[true, 0]]'::jsonb,
  'given a signed-in person or `jovi_api` at the database, when they call `jobs.last_estimates` (one door, that now says the job), then it is refused');
select ok(count(*) = 1
          and bool_and(p.prosrc !~* '\m(from|join)\s+(jobs|documents|identity|customers|ledger|dispatch|files|messaging)\.\w+\M(?!\s*\()'),
  'given another module''s schema, then analytics functions call its definer functions and read none of its tables')
  from pg_proc p
 where p.pronamespace = 'analytics'::regnamespace and p.proname = 'money_to_act_on';

select * from finish();
rollback;
