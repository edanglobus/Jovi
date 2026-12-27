-- B192 acceptance: more monthly breakdowns by payment method, lead source, weekday and hour, and
-- the top_payment_method highlight. Spec: agent-os/specs/2026-12-15-1200-more-breakdowns
-- Same door as B191 (month_breakdowns.sql): analytics.month_breakdowns as jovi_api, with the
-- caller's token claims set. Job time is scheduled_at, else created_at, in the business time zone.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

-- Olive owns Key Pro (New York). Ann and Dan are its techs. Bob owns Bob Locks (Chicago).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000092a0', '+15550009210', now()),
  ('00000000-0000-0000-0000-0000000092a1', '+15550009211', now()),
  ('00000000-0000-0000-0000-0000000092a3', '+15550009213', now()),
  ('00000000-0000-0000-0000-0000000092b0', '+15550009220', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000092a0', '+15550009210', 'Olive'),
  ('00000000-0000-0000-0000-0000000092a1', '+15550009211', 'Ann'),
  ('00000000-0000-0000-0000-0000000092a3', '+15550009213', 'Dan'),
  ('00000000-0000-0000-0000-0000000092b0', '+15550009220', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000920a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000920b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000092ad', '00000000-0000-0000-0000-00000000920a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000092ae', '00000000-0000-0000-0000-00000000920a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000092bd', '00000000-0000-0000-0000-00000000920b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000920a'::uuid, '00000000-0000-0000-0000-0000000092ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000920b', '00000000-0000-0000-0000-0000000092bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000920a', '00000000-0000-0000-0000-0000000092ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000920a', '00000000-0000-0000-0000-0000000092a0', '00000000-0000-0000-0000-0000000092ad', true),
  ('00000000-0000-0000-0000-00000000920a', '00000000-0000-0000-0000-0000000092a1', '00000000-0000-0000-0000-0000000092ae', true),
  ('00000000-0000-0000-0000-00000000920a', '00000000-0000-0000-0000-0000000092a3', '00000000-0000-0000-0000-0000000092ae', true),
  ('00000000-0000-0000-0000-00000000920b', '00000000-0000-0000-0000-0000000092b0', '00000000-0000-0000-0000-0000000092bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000092e1', '00000000-0000-0000-0000-00000000920a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000092e2', '00000000-0000-0000-0000-00000000920a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-0000000092e9', '00000000-0000-0000-0000-00000000920b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000092f1', '00000000-0000-0000-0000-00000000920a', '+15551119292', 'Carla', '1 Main St', 9),
  ('00000000-0000-0000-0000-0000000092f3', '00000000-0000-0000-0000-00000000920b', '+15553339292', null, null, 1);

-- Fixture helpers, as the database owner. A done job walks the legal order first.
create function pg_temp.id(tail text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000092' || tail)::uuid
$$;
-- Bulk jobs (the 80-job month): ids 00000000-0000-0000-0000-0000000093xx.
create function pg_temp.bulk(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000093' || lpad(to_hex(bulk.n), 2, '0'))::uuid
$$;

-- scheduled null is a "now" job: its job time is created.
create function pg_temp.new_job(job uuid, job_type text, lead text, scheduled timestamptz,
                                created timestamptz default '2026-01-01 12:00Z',
                                business uuid default '00000000-0000-0000-0000-00000000920a')
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         lead_source, scheduled_at)
  select new_job.job, new_job.business,
         case when new_job.business = '00000000-0000-0000-0000-00000000920a'::uuid
              then pg_temp.id('f1') else pg_temp.id('f3') end,
         pg_temp.id(new_job.job_type), '1 Main St',
         case when new_job.business = '00000000-0000-0000-0000-00000000920a'::uuid
              then pg_temp.id('a0') else pg_temp.id('b0') end,
         new_job.created, new_job.lead, new_job.scheduled
$$;

create function pg_temp.done(job uuid, tech text, amount bigint, method text, paid text, closed timestamptz)
returns void language plpgsql as $$
begin
  update jobs.jobs set status = 'accepted', tech_id = pg_temp.id(done.tech) where jobs.id = done.job;
  update jobs.jobs set status = 'on_the_way' where jobs.id = done.job;
  update jobs.jobs set status = 'arrived' where jobs.id = done.job;
  update jobs.jobs set status = 'done', amount_cents = done.amount, payment_method = done.method,
         paid_to = done.paid, tech_percent = 40, tech_share_cents = done.amount * 40 / 100,
         business_share_cents = done.amount - done.amount * 40 / 100,
         closed_at = done.closed, closed_by = pg_temp.id(done.tech)
   where jobs.id = done.job;
end
$$;

-- Key Pro, November 2026 (New York is UTC-5 after Nov 1), every job done unless said:
--   p1 Ann  Car lockout cash  to tech      $300 google   scheduled Sat Nov 7 19:30 (Sun 00:30Z),
--                                                       closed Mon Nov 9
--   p2 Dan  Car lockout cash  to business  $200 yelp     not scheduled, created Fri Nov 13 23:30
--                                                       (Sat 04:30Z)
--   p3 Ann  Rekey       card  to business  $150, corrected to $250, referral, Tue Nov 10 10:00
--   p4 Dan  Rekey       zelle to business  $100 no lead  Wed Nov 11 14:00
--   p5 Ann  Rekey       check to business  $100 other    Wed Nov 11 09:00
--   p6 Dan  Rekey       card  to tech      $100 repeat   Thu Nov 12 09:15
--   So: cash $500 (2 jobs, $300 to techs), card $350, check $100, zelle $100, no venmo;
--   google $300, referral $250, yelp $200, repeat $100, other $100, not set $100; revenue $1,050.
--   Nowhere: x1 canceled (yelp); x2 venmo $999 google, then deleted; x3 venmo $77 other closed
--   Oct 31 23:30 in New York (Nov 1 03:30Z).
-- Key Pro, 2025:
--   Feb: Ann cash $100, Dan card $100 (cash and card tie).
--   Mar: Ann cash $100 (one method).   Apr: Ann cash $0, Dan card $0 (revenue 0).
--   May: nothing.                      Aug: Ann cash $10 (so September is the best month).
--   Sep: 80 cash jobs, 40 Ann to tech $281 ($11,240), 40 Dan to business $176.50; 10 Dan card
--        to business $1,170: cash $18,300 of $30,000 = 61%; one job type.
-- Bob Locks, November 2026: venmo $123.45 google, Sat Nov 7 19:30 Chicago.
select pg_temp.new_job(pg_temp.id('01'), 'e1', 'google', '2026-11-08 00:30Z');
select pg_temp.new_job(pg_temp.id('02'), 'e1', 'yelp', null, '2026-11-14 04:30Z');
select pg_temp.new_job(pg_temp.id('03'), 'e2', 'referral', '2026-11-10 15:00Z');
select pg_temp.new_job(pg_temp.id('04'), 'e2', null, '2026-11-11 19:00Z');
select pg_temp.new_job(pg_temp.id('05'), 'e2', 'other', '2026-11-11 14:00Z');
select pg_temp.new_job(pg_temp.id('06'), 'e2', 'repeat', '2026-11-12 14:15Z');
select pg_temp.new_job(pg_temp.id('11'), 'e1', 'yelp', '2026-11-09 14:00Z');
select pg_temp.new_job(pg_temp.id('12'), 'e1', 'google', '2026-11-09 14:00Z');
select pg_temp.new_job(pg_temp.id('13'), 'e1', 'other', '2026-10-31 18:00Z');
select pg_temp.new_job(pg_temp.id('21'), 'e1', 'google', '2025-02-10 15:00Z');
select pg_temp.new_job(pg_temp.id('22'), 'e1', 'google', '2025-02-11 15:00Z');
select pg_temp.new_job(pg_temp.id('31'), 'e1', 'google', '2025-03-10 15:00Z');
select pg_temp.new_job(pg_temp.id('41'), 'e1', 'google', '2025-04-10 15:00Z');
select pg_temp.new_job(pg_temp.id('42'), 'e2', 'google', '2025-04-11 15:00Z');
select pg_temp.new_job(pg_temp.id('81'), 'e1', 'google', '2025-08-10 15:00Z');
select pg_temp.new_job(pg_temp.bulk(n), 'e1', 'google', '2025-09-10 15:00Z') from generate_series(1, 90) n;
select pg_temp.new_job(pg_temp.id('b1'), 'e9', 'google', '2026-11-08 01:30Z', '2026-01-01 12:00Z',
                       '00000000-0000-0000-0000-00000000920b');

select pg_temp.done(pg_temp.id('01'), 'a1', 30000, 'cash', 'tech', '2026-11-09 15:00Z');
select pg_temp.done(pg_temp.id('02'), 'a3', 20000, 'cash', 'business', '2026-11-14 15:00Z');
select pg_temp.done(pg_temp.id('03'), 'a1', 15000, 'card', 'business', '2026-11-10 17:00Z');
select pg_temp.done(pg_temp.id('04'), 'a3', 10000, 'zelle', 'business', '2026-11-11 20:00Z');
select pg_temp.done(pg_temp.id('05'), 'a1', 10000, 'check', 'business', '2026-11-11 16:00Z');
select pg_temp.done(pg_temp.id('06'), 'a3', 10000, 'card', 'tech', '2026-11-12 16:00Z');
select pg_temp.done(pg_temp.id('12'), 'a1', 99900, 'venmo', 'business', '2026-11-09 16:00Z');
select pg_temp.done(pg_temp.id('13'), 'a3', 7700, 'venmo', 'business', '2026-11-01 03:30Z');
update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('a1') where id = pg_temp.id('11');
update jobs.jobs set status = 'canceled', closed_at = '2026-11-09 15:00Z', closed_by = pg_temp.id('a0'),
       cancel_reason = 'Customer called off'
 where id = pg_temp.id('11');
select pg_temp.done(pg_temp.id('21'), 'a1', 10000, 'cash', 'business', '2025-02-10 16:00Z');
select pg_temp.done(pg_temp.id('22'), 'a3', 10000, 'card', 'business', '2025-02-11 16:00Z');
select pg_temp.done(pg_temp.id('31'), 'a1', 10000, 'cash', 'business', '2025-03-10 16:00Z');
select pg_temp.done(pg_temp.id('41'), 'a1', 0, 'cash', 'business', '2025-04-10 16:00Z');
select pg_temp.done(pg_temp.id('42'), 'a3', 0, 'card', 'business', '2025-04-11 16:00Z');
select pg_temp.done(pg_temp.id('81'), 'a1', 1000, 'cash', 'business', '2025-08-10 16:00Z');
select pg_temp.done(pg_temp.bulk(n), 'a1', 28100, 'cash', 'tech', '2025-09-10 16:00Z') from generate_series(1, 40) n;
select pg_temp.done(pg_temp.bulk(n), 'a3', 17650, 'cash', 'business', '2025-09-11 16:00Z') from generate_series(41, 80) n;
select pg_temp.done(pg_temp.bulk(n), 'a3', 117000, 'card', 'business', '2025-09-12 16:00Z') from generate_series(81, 90) n;
select pg_temp.done(pg_temp.id('b1'), 'b0', 12345, 'venmo', 'business', '2026-11-09 15:00Z');
-- The correction updates the job in place (as jobs.correct_amount's owner, like a real correction).
select platform.open_mark('jobs.correcting', pg_temp.id('03'));
update jobs.jobs set amount_cents = 25000, tech_share_cents = 10000, business_share_cents = 15000
 where id = pg_temp.id('03');
select platform.close_mark('jobs.correcting');
update jobs.jobs set deleted_at = now() where id = pg_temp.id('12');

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

-- plpgsql, so the file loads before the new lists exist (red step).
create function pg_temp.kp(month text) returns jsonb language plpgsql as $$
begin
  return analytics.month_breakdowns('00000000-0000-0000-0000-00000000920a', kp.month);
end
$$;
create function pg_temp.bob(month text) returns jsonb language plpgsql as $$
begin
  return analytics.month_breakdowns('00000000-0000-0000-0000-00000000920b', bob.month);
end
$$;
create function pg_temp.numbers(month text) returns jsonb language plpgsql as $$
begin
  return analytics.month_numbers('00000000-0000-0000-0000-00000000920a', numbers.month) -> 'current';
end
$$;
create function pg_temp.kinds(answer jsonb) returns text language sql as $$
  select coalesce(string_agg(h ->> 'kind', ',' order by n), '')
    from jsonb_array_elements(answer -> 'highlights') with ordinality x(h, n)
$$;
-- Sums of one list: revenue and jobs, to hold against month_numbers.
create function pg_temp.sums(answer jsonb, list text) returns bigint[] language sql as $$
  select array[coalesce(sum((x ->> 'revenue_cents')::bigint), -1), coalesce(sum((x ->> 'jobs_done')::bigint), -1)]
    from jsonb_array_elements(coalesce(answer -> list, '[]'::jsonb)) x
$$;
create function pg_temp.totals(month text) returns bigint[] language sql as $$
  select array[(pg_temp.numbers(totals.month) ->> 'revenue_cents')::bigint,
               (pg_temp.numbers(totals.month) ->> 'jobs_done')::bigint]
$$;
-- Only the B192 lists (revenue_by_month rightly holds October's closed job).
create function pg_temp.new_lists(answer jsonb) returns jsonb language sql as $$
  select jsonb_build_array(answer -> 'by_payment_method', answer -> 'by_lead_source',
                           answer -> 'by_weekday', answer -> 'by_hour')
$$;
-- A list of n items, item i zero but for the given ones: {index: [jobs, revenue]}.
create function pg_temp.slots(key text, n int, filled jsonb) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object(slots.key, i,
                     'jobs_done', coalesce((filled -> i::text ->> 0)::int, 0),
                     'revenue_cents', coalesce((filled -> i::text ->> 1)::bigint, 0)) order by i)
    from generate_series(0, slots.n - 1) i
$$;

-- Owner (analytics.view_all), November 2026.
select pg_temp.as_caller('a0');

-- By payment method (F9 payment method).
select is(pg_temp.kp('2026-11') -> 'by_payment_method',
  '[{"method": "cash", "jobs_done": 2, "revenue_cents": 50000, "collected_by_techs_cents": 30000},
    {"method": "card", "jobs_done": 2, "revenue_cents": 35000, "collected_by_techs_cents": 10000},
    {"method": "check", "jobs_done": 1, "revenue_cents": 10000, "collected_by_techs_cents": 0},
    {"method": "zelle", "jobs_done": 1, "revenue_cents": 10000, "collected_by_techs_cents": 0}]'::jsonb,
  'given done jobs paid by cash, card and Zelle in November 2026, when the owner asks 2026-11, then byPaymentMethod has one line per method with its jobs done and revenue, most revenue first');
select is(pg_temp.kp('2025-02') -> 'by_payment_method',
  '[{"method": "cash", "jobs_done": 1, "revenue_cents": 10000, "collected_by_techs_cents": 0},
    {"method": "card", "jobs_done": 1, "revenue_cents": 10000, "collected_by_techs_cents": 0}]'::jsonb,
  'given two methods with the same revenue, when the lines are read, then they follow paymentMethods order (cash, card, check, zelle, venmo)');
select ok(pg_temp.kp('2026-11') -> 'by_payment_method' is not null
          and not jsonb_path_exists(pg_temp.kp('2026-11') -> 'by_payment_method', '$[*] ? (@.method == "venmo")'),
  'given a method with no done job in the month, when the lines are read, then it has no line');
select is(pg_temp.kp('2026-11') #> '{by_payment_method,0}',
  '{"method": "cash", "jobs_done": 2, "revenue_cents": 50000, "collected_by_techs_cents": 30000}'::jsonb,
  'given cash jobs of $300 paid to the tech and $200 paid to the business, when the month is read, then the cash line has revenue 50000 and collectedByTechsCents 30000');
select is(pg_temp.sums(pg_temp.kp('2026-11'), 'by_payment_method'), pg_temp.totals('2026-11'),
  'given the payment method lines, when they are added, then revenue equals getMonthInsights current.revenueCents and jobs equal the month''s done jobs');

-- By lead source (F9 lead source).
select is(pg_temp.kp('2026-11') -> 'by_lead_source',
  '[{"lead_source": "google", "jobs_done": 1, "revenue_cents": 30000},
    {"lead_source": "referral", "jobs_done": 1, "revenue_cents": 25000},
    {"lead_source": "yelp", "jobs_done": 1, "revenue_cents": 20000},
    {"lead_source": "repeat", "jobs_done": 1, "revenue_cents": 10000},
    {"lead_source": "other", "jobs_done": 1, "revenue_cents": 10000},
    {"lead_source": null, "jobs_done": 1, "revenue_cents": 10000}]'::jsonb,
  'given done jobs from Google, Yelp and referral, when the owner reads the month, then byLeadSource has one line per source with jobs done and revenue, most revenue first, ties in leadSources order');
select is(pg_temp.kp('2026-11') #> '{by_lead_source,-1}',
  '{"lead_source": null, "jobs_done": 1, "revenue_cents": 10000}'::jsonb,
  'given done jobs saved with no lead source, when the month is read, then one line with leadSource null holds them and comes last');
select is(pg_temp.sums(pg_temp.kp('2026-11'), 'by_lead_source'), pg_temp.totals('2026-11'),
  'given the lead source lines, when they are added, then revenue equals current.revenueCents');

-- By day and hour (F9 day and hour).
select is(pg_temp.kp('2025-05') -> 'by_weekday', pg_temp.slots('weekday', 7, '{}'),
  'given any month, when the breakdowns are read, then byWeekday has 7 items, weekday 0 (Sunday) to 6, with 0 jobs and 0 revenue where none');
select is(pg_temp.kp('2025-05') -> 'by_hour', pg_temp.slots('hour', 24, '{}'),
  'given any month, when the breakdowns are read, then byHour has 24 items, hour 0 to 23, with 0 jobs and 0 revenue where none');
select is(pg_temp.kp('2026-11') -> 'by_weekday',
  pg_temp.slots('weekday', 7, '{"2": [1, 25000], "3": [2, 20000], "4": [1, 10000], "5": [1, 20000], "6": [1, 30000]}'),
  'given November''s done jobs, when the month is read, then byWeekday counts each on the weekday of its job time in the business time zone');
select is(pg_temp.kp('2026-11') -> 'by_hour',
  pg_temp.slots('hour', 24, '{"9": [2, 20000], "10": [1, 25000], "14": [1, 10000], "19": [1, 30000], "23": [1, 20000]}'),
  'given November''s done jobs, when the month is read, then byHour counts each on the hour of its job time in the business time zone');
select ok(pg_temp.kp('2026-11') #> '{by_weekday,6}' = '{"weekday": 6, "jobs_done": 1, "revenue_cents": 30000}'::jsonb
          and pg_temp.kp('2026-11') #> '{by_hour,19}' = '{"hour": 19, "jobs_done": 1, "revenue_cents": 30000}'::jsonb
          and pg_temp.kp('2026-11') #> '{by_weekday,0,jobs_done}' = '0'::jsonb
          and pg_temp.kp('2026-11') #> '{by_hour,0,jobs_done}' = '0'::jsonb,
  'given a job scheduled for Saturday 19:30 in the business time zone and closed on Monday, when the month is read, then it counts on weekday 6 and hour 19');
select ok(pg_temp.kp('2026-11') #> '{by_weekday,5}' = '{"weekday": 5, "jobs_done": 1, "revenue_cents": 20000}'::jsonb
          and pg_temp.kp('2026-11') #> '{by_hour,23}' = '{"hour": 23, "jobs_done": 1, "revenue_cents": 20000}'::jsonb
          and pg_temp.kp('2026-11') #> '{by_hour,4,jobs_done}' = '0'::jsonb,
  'given a job with no scheduled time created at 23:30 on a Friday in the business time zone (Saturday in UTC), when the month is read, then it counts on weekday 5 and hour 23');
select ok(pg_temp.sums(pg_temp.kp('2026-11'), 'by_weekday') = pg_temp.totals('2026-11')
          and pg_temp.sums(pg_temp.kp('2026-11'), 'by_hour') = pg_temp.totals('2026-11'),
  'given the weekday items and the hour items, when each list is added, then revenue equals current.revenueCents and jobs the month''s done jobs');

-- Same rules as B191 (v0-acceptance F9).
select ok(pg_temp.kp('2026-11') -> 'by_payment_method' is not null
          and pg_temp.new_lists(pg_temp.kp('2026-11'))::text not like '%venmo%'
          and pg_temp.new_lists(pg_temp.kp('2026-11'))::text not like '%99900%'
          and pg_temp.new_lists(pg_temp.kp('2026-11'))::text not like '%7700%'
          and pg_temp.kp('2026-11') #> '{by_lead_source,2,jobs_done}' = '1'::jsonb
          and pg_temp.sums(pg_temp.kp('2026-11'), 'by_lead_source') = array[105000, 6]::bigint[],
  'given a canceled job, a deleted job and a done job closed in October, when November is read, then none of them counts in any new list');
select ok(pg_temp.kp('2026-11') #> '{by_payment_method,1,revenue_cents}' = '35000'::jsonb
          and pg_temp.kp('2026-11') #> '{by_lead_source,1,revenue_cents}' = '25000'::jsonb
          and pg_temp.kp('2026-11') #> '{by_weekday,2,revenue_cents}' = '25000'::jsonb
          and pg_temp.kp('2026-11') #> '{by_hour,10,revenue_cents}' = '25000'::jsonb,
  'given a done job whose amount the owner corrected, when the month is read, then the new lists use the corrected amount');

-- Payment method highlight (F9 insight cards, design "Cash was 61% of payments").
select is(pg_temp.kp('2025-09') #> '{highlights,0}',
  '{"kind": "top_payment_method", "method": "cash", "revenue_cents": 1830000, "collected_by_techs_cents": 1124000,
    "jobs_done": 80, "share_basis_points": 6100}'::jsonb,
  'given cash is 61% of the month''s revenue from 80 jobs, $11,240 of it paid to techs, and 2 or more methods have revenue, when the owner reads the month, then a top_payment_method highlight has method cash, its revenue, collectedByTechsCents 1124000, 80 jobs and 6100 basis points');
select is(pg_temp.kp('2026-11') #> '{highlights,1}',
  '{"kind": "top_payment_method", "method": "cash", "revenue_cents": 50000, "collected_by_techs_cents": 30000,
    "jobs_done": 2, "share_basis_points": 4762}'::jsonb,
  'given cash is 50000 of 105000, when the month is read, then the top_payment_method share is 4762 basis points (half up)');
select ok(pg_temp.kp('2025-03') -> 'highlights' is not null
          and pg_temp.kinds(pg_temp.kp('2025-03')) not like '%top_payment_method%'
          and pg_temp.kp('2025-03') #> '{by_payment_method,0,method}' = '"cash"'::jsonb,
  'given only one payment method has revenue, when the month is read, then there is no top_payment_method highlight');
select ok(pg_temp.kp('2025-04') -> 'highlights' is not null
          and pg_temp.kinds(pg_temp.kp('2025-04')) not like '%top_payment_method%'
          and jsonb_array_length(pg_temp.kp('2025-04') -> 'by_payment_method') = 2,
  'given the month''s revenue is 0, when the month is read, then there is no top_payment_method highlight');
select is(pg_temp.kp('2025-02') #> '{highlights,0}',
  '{"kind": "top_payment_method", "method": "cash", "revenue_cents": 10000, "collected_by_techs_cents": 0,
    "jobs_done": 1, "share_basis_points": 5000}'::jsonb,
  'given two methods tie on revenue, when the month is read, then the highlight names the one first in paymentMethods order');
select is(pg_temp.kinds(pg_temp.kp('2026-11')), 'top_job_type,top_payment_method,top_tech',
  'given all four rules apply, when the month is read, then the highlights are top_job_type, top_payment_method, top_tech, and best_month is left out (at most 3)');
select is(pg_temp.kinds(pg_temp.kp('2025-09')), 'top_payment_method,top_tech,best_month',
  'given top_job_type does not apply and the other three do, when the month is read, then the highlights are top_payment_method, top_tech, best_month');

-- Two businesses: Bob reads only his own venmo job; Key Pro's lists hold none of it.
select ok(pg_temp.kp('2026-11') -> 'by_payment_method' is not null
          and pg_temp.kp('2026-11')::text not like '%12345%',
  'given two businesses, when the owner of Key Pro asks, then no job of the other counts in any new list');
select pg_temp.as_caller('b0');
select is(pg_temp.bob('2026-11') -> 'by_payment_method',
  '[{"method": "venmo", "jobs_done": 1, "revenue_cents": 12345, "collected_by_techs_cents": 0}]'::jsonb,
  'given two businesses, when the owner of one asks, then no job of the other counts in any new list (payment method)');
select is(pg_temp.bob('2026-11') -> 'by_lead_source',
  '[{"lead_source": "google", "jobs_done": 1, "revenue_cents": 12345}]'::jsonb,
  'given two businesses, when the owner of one asks, then no job of the other counts in any new list (lead source)');
select ok(pg_temp.sums(pg_temp.bob('2026-11'), 'by_weekday') = array[12345, 1]::bigint[]
          and pg_temp.sums(pg_temp.bob('2026-11'), 'by_hour') = array[12345, 1]::bigint[]
          and pg_temp.bob('2026-11') #> '{by_weekday,6,jobs_done}' = '1'::jsonb
          and pg_temp.bob('2026-11') #> '{by_hour,19,jobs_done}' = '1'::jsonb,
  'given two businesses, when the owner of one asks, then no job of the other counts in any new list (weekday and hour, in its own time zone)');
select ok(pg_temp.fails_with($$select analytics.month_breakdowns('00000000-0000-0000-0000-00000000920a', '2026-11')$$, '42501'),
  'given someone not in the business, when they ask, then the database still refuses (42501, the API answers 404 not_found)');

-- Who sees what (8.6): Ann, a tech, November.
select pg_temp.as_caller('a1');
select is(pg_temp.kp('2026-11') -> 'by_payment_method',
  '[{"method": "cash", "jobs_done": 1, "revenue_cents": 30000, "collected_by_techs_cents": 30000},
    {"method": "card", "jobs_done": 1, "revenue_cents": 25000, "collected_by_techs_cents": 0},
    {"method": "check", "jobs_done": 1, "revenue_cents": 10000, "collected_by_techs_cents": 0}]'::jsonb,
  'given a tech and another tech''s jobs, when the first asks a month, then the payment method list counts only the caller''s jobs');
select is(pg_temp.kp('2026-11') -> 'by_lead_source',
  '[{"lead_source": "google", "jobs_done": 1, "revenue_cents": 30000},
    {"lead_source": "referral", "jobs_done": 1, "revenue_cents": 25000},
    {"lead_source": "other", "jobs_done": 1, "revenue_cents": 10000}]'::jsonb,
  'given a tech and another tech''s jobs, when the first asks a month, then the lead source list counts only the caller''s jobs');
select is(pg_temp.kp('2026-11') -> 'by_weekday',
  pg_temp.slots('weekday', 7, '{"2": [1, 25000], "3": [1, 10000], "6": [1, 30000]}'),
  'given a tech and another tech''s jobs, when the first asks a month, then the weekday list counts only the caller''s jobs');
select is(pg_temp.kp('2026-11') -> 'by_hour',
  pg_temp.slots('hour', 24, '{"9": [1, 10000], "10": [1, 25000], "19": [1, 30000]}'),
  'given a tech and another tech''s jobs, when the first asks a month, then the hour list counts only the caller''s jobs');
select is(pg_temp.sums(pg_temp.kp('2026-11'), 'by_payment_method'), pg_temp.totals('2026-11'),
  'given a tech, when their payment method lines are added, then they equal their own current.revenueCents and jobs done');
select is(pg_temp.kp('2026-11') -> 'highlights', '[]'::jsonb,
  'given a tech, when they ask, then highlights are empty (no top_payment_method)');
select is(pg_temp.kp('2025-09') -> 'highlights', '[]'::jsonb,
  'given a tech in a month where the owner sees top_payment_method, when they ask, then highlights are empty');

-- Dan, the other tech: none of Ann's jobs.
select pg_temp.as_caller('a3');
select is(pg_temp.kp('2026-11') -> 'by_payment_method',
  '[{"method": "cash", "jobs_done": 1, "revenue_cents": 20000, "collected_by_techs_cents": 0},
    {"method": "card", "jobs_done": 1, "revenue_cents": 10000, "collected_by_techs_cents": 10000},
    {"method": "zelle", "jobs_done": 1, "revenue_cents": 10000, "collected_by_techs_cents": 0}]'::jsonb,
  'another tech''s jobs change none of a tech''s payment method lines');

select * from finish();
rollback;
