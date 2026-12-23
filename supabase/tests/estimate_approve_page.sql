-- B333 acceptance in the database: what the estimate email and page read, the inbox hash of the
-- limits (B517), and who is told the customer's answer.
-- Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page
-- The email, page and routes are in apps/api/.../estimate.page.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);
-- These calls come from the API that sends the email; what the one before gets is tested last.
set local jobs.emails_estimates = 'on';

-- Fixtures, written as the database owner. Olive owns Key Pro and works jobs too; Ann, Dan and Rex
-- are techs (Rex is removed later); Hal sees every job but can't close one. Bob owns Bob Locks.
create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-000000333' || tag)::uuid $$;
create function pg_temp.a() returns uuid language sql immutable as $$ select pg_temp.id('00a') $$;
create function pg_temp.b() returns uuid language sql immutable as $$ select pg_temp.id('00b') $$;
create function pg_temp.job(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-0000003331' || lpad(n::text, 2, '0'))::uuid $$;
create function pg_temp.est(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-0000003332' || lpad(n::text, 2, '0'))::uuid $$;
create function pg_temp.customer(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-0000003333' || lpad(n::text, 2, '0'))::uuid $$;

create temp table people (name text primary key, id uuid, phone text) on commit drop;
insert into people values
  ('olive', pg_temp.id('0a0'), '+15550333010'), ('ann', pg_temp.id('0a1'), '+15550333011'),
  ('dan', pg_temp.id('0a2'), '+15550333012'), ('hal', pg_temp.id('0a3'), '+15550333013'),
  ('rex', pg_temp.id('0a4'), '+15550333014'), ('bob', pg_temp.id('0b0'), '+15550333020');
insert into auth.users (id, phone, phone_confirmed_at) select id, phone, now() from people;
insert into identity.users (id, phone, name) select id, phone, initcap(name) from people;
insert into identity.businesses (id, name, time_zone, phone, address_street, address_city, address_region,
                                 address_postal_code, address_country) values
  (pg_temp.a(), 'Key Pro', 'America/Chicago', '+15125550100', '100 Congress Ave', 'Austin', 'TX', '78701', 'US'),
  (pg_temp.b(), 'Bob Locks', 'America/Chicago', '+15125550200', '1 Elm St', 'Dallas', 'TX', '75001', 'US');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.a(), 'owner', 'Owner'), (pg_temp.id('ad1'), pg_temp.a(), 'technician', 'Technician'),
  (pg_temp.id('ad2'), pg_temp.a(), 'dispatcher', 'Dispatcher'), (pg_temp.id('bd0'), pg_temp.b(), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.a(), pg_temp.id('ad0'), key from identity.permissions
  union all select pg_temp.b(), pg_temp.id('bd0'), key from identity.permissions
  union all select pg_temp.a(), pg_temp.id('ad1'), k from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all select pg_temp.a(), pg_temp.id('ad2'), k from unnest(array['job.create', 'job.view_all']) k;
insert into identity.memberships (business_id, user_id, role_id)
  select case name when 'bob' then pg_temp.b() else pg_temp.a() end, id,
         pg_temp.id(case name when 'olive' then 'ad0' when 'hal' then 'ad2' when 'bob' then 'bd0' else 'ad1' end)
    from people;
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0e1'), pg_temp.a(), 'smart_lock', 'Smart lock install', 'lock', 60),
  (pg_temp.id('0e2'), pg_temp.b(), 'rekey', 'Rekey', 'key', 60);

create function pg_temp.person(who text) returns uuid language sql stable as $$
  select p.id from people p where p.name = who $$;

-- Job n with its own customer n (customer<n>@example.com) and estimate n: E-10<n>, $97.43, with one
-- line of 2 x $45.00, sent at `sent_at` for 30 days, or a draft when it is null.
create function pg_temp.seed(n int, business uuid default pg_temp.a(), sent_at timestamptz default now())
returns void language plpgsql as $$
begin
  insert into customers.customers (id, business_id, phone, name, email, last_address, job_count)
  values (pg_temp.customer(n), business, '+155533300' || lpad(n::text, 2, '0'), 'Sarah Miller',
          'customer' || n || '@example.com', '12 Oak St', 1);
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, quoted_price_cents)
  values (pg_temp.job(n), business, pg_temp.customer(n),
          pg_temp.id(case when business = pg_temp.a() then '0e1' else '0e2' end), '12 Oak St, Austin',
          pg_temp.person(case when business = pg_temp.a() then 'olive' else 'bob' end), 13000);
  perform pg_temp.version(n, n, 1, null, sent_at, business);
end
$$;
create function pg_temp.version(e int, n int, version int, before uuid, sent_at timestamptz,
                                business uuid default pg_temp.a()) returns void language plpgsql as $$
begin
  insert into jobs.estimates (id, business_id, job_id, number, version, previous_version_id, status,
                              tax_basis_points, valid_days, note, subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.est(e), business, pg_temp.job(n), 1000 + n, version, before, 'draft', 825, 30,
          'Side door', 9000, 743, 9743, pg_temp.person(case when business = pg_temp.a() then 'olive' else 'bob' end));
  insert into jobs.estimate_lines (business_id, estimate_id, position, text, quantity, unit_cents, total_cents)
  values (business, pg_temp.est(e), 1, 'Rekey cylinder', 2, 4500, 9000);
  if sent_at is not null then
    update jobs.estimates e2 set status = 'sent', sent_at = version.sent_at,
           valid_until = version.sent_at + interval '30 days'
     where e2.id = pg_temp.est(e);
  end if;
end
$$;

grant usage on schema extensions to jovi_api;

-- Runs one call as the API: for a person, or with no caller (who null) as the listener and the page
-- do. Its answer as text, or the SQLSTATE; a missing function answers 42883, so each line fails alone.
create function pg_temp.api(who text, stmt text) returns text language plpgsql as $$
declare
  result text;
  claims text := coalesce(json_build_object('sub', pg_temp.person(who), 'role', 'authenticated')::text, '');
begin
  perform set_config('request.jwt.claims', case when who is null then '' else claims end, true);
  set local role jovi_api;
  execute stmt into result;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return result;
exception when others then
  reset role;
  return sqlstate;
end
$$;
-- The answer as json; an SQLSTATE becomes {"error": ...}.
create function pg_temp.asked(fn text, n int, business uuid default pg_temp.a()) returns jsonb
language plpgsql as $$
declare
  answer text := pg_temp.api(null, format('select %s(%L, %L)::text', fn, business, pg_temp.est(n)));
begin
  return case when answer like '{%' then answer::jsonb else jsonb_build_object('error', answer) end;
end
$$;
create function pg_temp.email(n int, business uuid default pg_temp.a()) returns jsonb language sql as $$
  select pg_temp.asked('messaging.estimate_email', n, business) $$;
create function pg_temp.page(n int, business uuid default pg_temp.a()) returns jsonb language sql as $$
  select pg_temp.asked('messaging.estimate_page', n, business) $$;
create function pg_temp.pages(variadic ns int[]) returns text[] language sql as $$
  select array_agg(coalesce(pg_temp.page(n) ->> 'outcome', pg_temp.page(n) ->> 'error') order by at)
    from unnest(ns) with ordinality as u(n, at) $$;
create function pg_temp.decide(n int, decision text, business uuid default pg_temp.a()) returns text
language sql as $$
  select coalesce(a::jsonb ->> 'outcome', a)
    from (select pg_temp.api(null, format('select jobs.decide_estimate(%L, %L, %L)::text',
                                          business, pg_temp.est(n), decision)) as a) x $$;
create function pg_temp.by_hand(who text, n int, decision text) returns text language sql as $$
  select a::jsonb ->> 'outcome'
    from (select pg_temp.api(who, format('select jobs.decide_estimate_by_hand(%L, %L, %L, ''phone'', 9743)::text',
                                         pg_temp.a(), pg_temp.est(n), decision)) as a) x $$;

-- Who was told what about job n: "ann estimate_approved", one entry per row, in order.
create function pg_temp.told(n int) returns text[] language sql as $$
  select coalesce(array_agg(p.name || ' ' || x.category order by p.name, x.category), '{}')
    from messaging.notifications x join people p on p.id = x.user_id
   where x.job_id = pg_temp.job(n) and x.category like 'estimate\_%' $$;
create function pg_temp.pushed(n int) returns text[] language sql as $$
  select coalesce(array_agg(p.name order by p.name), '{}')
    from platform.outbox o
    join messaging.notifications x on x.id = (o.payload ->> 'notificationId')::uuid
    join people p on p.id = x.user_id
   where o.name = 'NotificationSaved' and x.job_id = pg_temp.job(n) and x.category like 'estimate\_%' $$;

-- Times and closes that the triggers would refuse, as if they had happened.
create function pg_temp.set_row(stmt text) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;
  execute stmt;
  set local session_replication_role = origin;
end
$$;
create function pg_temp.end_job(n int, how text) returns void language sql as $$
  select pg_temp.set_row(case how
    when 'canceled' then format('update jobs.jobs set status = ''canceled'' where id = %L', pg_temp.job(n))
    when 'deleted' then format('update jobs.jobs set deleted_at = now() where id = %L', pg_temp.job(n))
    else format('update jobs.jobs set tech_id = %L, status = ''done'', amount_cents = 100,
                        payment_method = ''cash'', paid_to = ''business'', tech_percent = 0,
                        tech_share_cents = 0, business_share_cents = 100, closed_at = now(), closed_by = %L
                  where id = %L', pg_temp.person('ann'), pg_temp.person('ann'), pg_temp.job(n)) end) $$;

-- 1 open; 2 draft; 3 approved; 4 declined; 5 replaced; 6 expired; 7 its job done; 8 its job canceled;
-- 9 deleted; 10 its job deleted; 11 its customer erased; 12 no email now; 13 approved 31 days ago;
-- 14 approved and its job done; 20 of Bob Locks.
do $$
declare
  n int;
begin
  foreach n in array array[1, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14] loop perform pg_temp.seed(n); end loop;
  perform pg_temp.seed(2, sent_at => null);
  perform pg_temp.seed(6, sent_at => now() - interval '31 days');
  perform pg_temp.seed(20, pg_temp.b());
end
$$;
update jobs.estimates set status = 'replaced' where id = pg_temp.est(5);
update jobs.estimates set deleted_at = now() where id = pg_temp.est(9);
update customers.customers set email = null where id = pg_temp.customer(12);
create temp table steps (name text primary key, answer text) on commit drop;
insert into steps values
  ('3', pg_temp.decide(3, 'approved')), ('4', pg_temp.decide(4, 'declined')),
  ('13', pg_temp.decide(13, 'approved')), ('14', pg_temp.decide(14, 'approved'));
select pg_temp.set_row(format('update jobs.estimates set decided_at = now() - interval ''31 days'' where id = %L',
                              pg_temp.est(13)));
select pg_temp.end_job(7, 'done');
select pg_temp.end_job(8, 'canceled');
select pg_temp.end_job(10, 'deleted');
select pg_temp.end_job(11, 'canceled');
select pg_temp.end_job(14, 'done');
insert into steps values ('erase', pg_temp.api('olive', format('select customers.erase(%L, %L) ->> ''outcome''',
                                                               pg_temp.a(), pg_temp.customer(11))));
select is(
  (select array_agg(answer order by name) from steps),
  array['decided', 'decided', 'decided', 'decided', 'erased'],
  'The fixtures: decisions and the erase were saved'
);

-- The email ----------------------------------------------------------------------------------------

select is(
  pg_temp.email(1) - 'validUntil',
  jsonb_build_object(
    'outcome', 'send', 'to', customers.email_of(pg_temp.a(), pg_temp.customer(1)),
    -- B533: the hash the link carries.
    'inbox', encode(sha256(convert_to('customer1@example.com', 'UTF8')), 'hex'), 'name', 'Key Pro',
    'phone', '+15125550100', 'address', identity.business_for_email(pg_temp.a()) -> 'address',
    'suppressed', false, 'logoId', null, 'timeZone', 'America/Chicago', 'number', 1001,
    'customerName', 'Sarah Miller', 'title', 'Smart lock install', 'jobAddress', '12 Oak St, Austin',
    'totalCents', 9743),
  'Given an open estimate, when messaging.estimate_email is asked, then it answers the customer''s address and what the email says'
);

select is(
  (pg_temp.email(1) ->> 'validUntil')::timestamptz,
  (select valid_until from jobs.estimates where id = pg_temp.est(1)),
  'Given an open estimate, when messaging.estimate_email is asked, then valid until is the saved one'
);

select is(
  (select array_agg(coalesce(pg_temp.email(n) ->> 'outcome', pg_temp.email(n) ->> 'error') order by n)
     from generate_series(2, 12) n),
  array_fill('skipped'::text, array[11]),
  'Given an estimate that is a draft, was decided, replaced, expired or deleted, whose job closed or is deleted, or whose customer was erased or has no email now, when its event runs, then nothing is sent'
);

insert into messaging.email_suppressions (business_id, email_hash)
  values (pg_temp.a(), messaging.email_hash(customers.email_of(pg_temp.a(), pg_temp.customer(1))));
select is(
  array[pg_temp.email(1) ->> 'outcome', pg_temp.email(1) ->> 'suppressed'],
  array['send', 'true'],
  'Given an unsubscribed address, when an estimate is sent, then it still gets the estimate'
);

-- The page -----------------------------------------------------------------------------------------

select is(
  pg_temp.page(1) - 'validUntil',
  jsonb_build_object(
    'outcome', 'found',
    'business', jsonb_build_object('name', 'Key Pro', 'phone', '+15125550100', 'city', 'Austin', 'region', 'TX'),
    'logoId', null, 'timeZone', 'America/Chicago', 'number', 1001, 'customerName', 'Sarah Miller',
    'title', 'Smart lock install', 'status', 'sent', 'decidedAt', null,
    'lines', jsonb_build_array(jsonb_build_object('text', 'Rekey cylinder', 'quantity', 2,
                                                  'unitCents', 4500, 'totalCents', 9000)),
    'taxBasisPoints', 825, 'taxCents', 743, 'totalCents', 9743, 'note', 'Side door'),
  'Given an open estimate, when messaging.estimate_page is asked, then it answers what the page shows and never the customer''s email, phone or address'
);

select is(
  array[pg_temp.page(3) ->> 'status', pg_temp.page(3) ->> 'totalCents', pg_temp.page(4) ->> 'status',
        ((pg_temp.page(4) ->> 'decidedAt')::timestamptz = now())::text, pg_temp.page(14) ->> 'status'],
  array['approved', '9743', 'declined', 'true', 'approved'],
  'Given an approved or declined estimate, also one whose job is done, when its link is opened within 30 days of the decision, then it still shows'
);

select is(
  pg_temp.pages(5, 6, 7, 8, 13),
  array_fill('closed'::text, array[5]),
  'Given an estimate that expired, was replaced, whose job was done or canceled while it was open, or that was decided over 30 days ago, when its link is opened, then it is closed'
);

select is(
  (select array_agg(distinct key order by key)
     from unnest(array[5, 6, 7, 8, 13]) n, jsonb_object_keys(pg_temp.page(n)) key),
  array['business', 'logoId', 'outcome'],
  'Given a closed estimate, when its link is opened, then no price, line, note or customer name is in the answer'
);

select is(
  pg_temp.pages(2, 9, 10, 11, 20),
  array_fill('not_found'::text, array[5]),
  'Given a link of a draft, a deleted estimate or job, an erased customer or another business''s estimate, when it is opened, then it answers not_found'
);

-- The limits (B517) --------------------------------------------------------------------------------

update jobs.jobs set tech_id = pg_temp.person('ann') where id = pg_temp.job(1);
create function pg_temp.inbox(who text, n int, business uuid default pg_temp.a()) returns text language sql as $$
  select pg_temp.api(who, format('select jobs.estimate_inbox(%L, %L)', business, pg_temp.est(n))) $$;
select is(
  array[pg_temp.inbox('olive', 1), pg_temp.inbox('ann', 1)],
  array_fill(encode(sha256(convert_to('customer1@example.com', 'UTF8')), 'hex'), array[2]),
  'Given a sent estimate, when the owner or the job''s own tech asks for `jobs.estimate_inbox`, then both get the hash, never the address'
);

select is(
  array[pg_temp.inbox('dan', 1), pg_temp.inbox('bob', 1), pg_temp.inbox('bob', 1, pg_temp.b()),
        pg_temp.inbox('olive', 12), pg_temp.inbox('hal', 1)],
  array[null, null, null, null, '42501'],
  'Given a tech of another job or an owner of another business, when they ask for `jobs.estimate_inbox`, then they get null; a member without job.close gets 42501'
);

-- Sending needs the postal address: 21 is version 2 of a sent 1.
select pg_temp.seed(21);
select pg_temp.version(41, 21, 2, pg_temp.est(21), null);
create temp table address_of on commit drop as
  select address_street, address_city, address_region, address_postal_code, address_country
    from identity.businesses where id = pg_temp.a();
update identity.businesses set address_street = null, address_city = null, address_region = null,
       address_postal_code = null, address_country = null where id = pg_temp.a();
create temp table unsent on commit drop as
  select pg_temp.api('olive', format('select jobs.send_estimate(%L, %L) ->> ''outcome''', pg_temp.a(), pg_temp.est(41))) as answer;
update identity.businesses b
   set (address_street, address_city, address_region, address_postal_code, address_country) = (select * from address_of)
 where b.id = pg_temp.a();
select is(
  (select array[u.answer, one.status, two.status,
                (select count(*)::text from platform.outbox o
                  where o.name = 'EstimateSent' and o.payload ->> 'estimateId' = two.id::text)]
     from unsent u, jobs.estimates one, jobs.estimates two
    where one.id = pg_temp.est(21) and two.id = pg_temp.est(41)),
  array['no_business_address', 'sent', 'draft', '0'],
  'Given a business with no postal address, when an estimate is sent, then it answers no_business_address, stays a draft and the version before it stays sent'
);

-- A job a tech added (B435): what they typed is not what is saved. 33: the owner cleared the saved one.
select pg_temp.seed(n, sent_at => null) from generate_series(32, 33) n;
update jobs.jobs set tech_id = pg_temp.person('ann') where id in (pg_temp.job(32), pg_temp.job(33));
insert into jobs.tech_adds (business_id, job_id, added_by, customer_name, customer_email)
  select pg_temp.a(), pg_temp.job(n), pg_temp.person('ann'), 'Typed Name', 'typed@example.com'
    from generate_series(32, 33) n;
update customers.customers set email = null where id = pg_temp.customer(33);
create temp table typed on commit drop as
  select n, pg_temp.api('ann', format('select jobs.send_estimate(%L, %L)::text', pg_temp.a(), pg_temp.est(n))) as answer
    from generate_series(32, 33) n;
select is(
  (select array[t.answer::jsonb ->> 'outcome', (t.answer ~ '@|Sarah|Typed')::text, pg_temp.email(32) ->> 'to',
                pg_temp.email(32) ->> 'customerName',
                (pg_temp.inbox('ann', 32) = encode(messaging.email_hash('customer32@example.com'), 'hex'))::text]
     from typed t where t.n = 32),
  array['sent', 'false', 'customer32@example.com', 'Sarah Miller', 'true'],
  'Given a job a tech added with another email than the saved one, when they send its estimate, then the saved address is emailed and counted, and the answer tells them neither'
);
select is(
  (select array[t.answer, e.status, pg_temp.email(33) ->> 'outcome']
     from typed t join jobs.estimates e on e.id = pg_temp.est(33) where t.n = 33),
  array['{"outcome": "no_customer_email"}', 'draft', 'skipped'],
  'Given a job a tech added with an email, when the owner cleared the saved one before the send, then it answers no_customer_email, stays a draft and the typed address gets nothing'
);

-- Notices ------------------------------------------------------------------------------------------
-- 22 Ann's, approved twice; 23 Ann's, declined; 24 no tech; 25 Rex's, who was removed; 26 Olive's own;
-- 27 Ann's, by hand; 28 Dan's, two versions; 29 and 30 Ann's after she turned approvals off; 31 Dan's in
-- his quiet hours.

select pg_temp.seed(n) from generate_series(22, 31) n;
update jobs.jobs j set tech_id = pg_temp.person(t.who)
  from (values (22, 'ann'), (23, 'ann'), (25, 'rex'), (26, 'olive'), (27, 'ann'), (28, 'dan'), (29, 'ann'),
               (30, 'ann'), (31, 'dan')) t(n, who)
 where j.id = pg_temp.job(t.n);
update identity.memberships set active = false where user_id = pg_temp.person('rex');
create temp table answers (n int, answer text) on commit drop;
insert into answers values (22, pg_temp.decide(22, 'approved'));
insert into answers values (22, pg_temp.decide(22, 'approved'));
insert into answers values (23, pg_temp.decide(23, 'declined'));
insert into answers values (24, pg_temp.decide(24, 'approved'));
insert into answers values (25, pg_temp.decide(25, 'approved'));
insert into answers values (26, pg_temp.decide(26, 'approved'));
insert into answers values (27, pg_temp.by_hand('olive', 27, 'approved'));
insert into answers values (28, pg_temp.decide(28, 'declined'));
select pg_temp.version(48, 28, 2, pg_temp.est(28), now());
insert into answers values (48, pg_temp.decide(48, 'approved'));

select is(
  pg_temp.told(22),
  array['ann estimate_approved', 'hal estimate_approved', 'olive estimate_approved'],
  'Given a job with a tech, when the customer approves, also twice, then each person with `job.view_all` and the tech get one `estimate_approved` notice with the job'
);
select is(
  array[pg_temp.told(23)::text, pg_temp.pushed(22)::text, pg_temp.pushed(23)::text],
  array['{"ann estimate_declined","hal estimate_declined","olive estimate_declined"}', '{ann,hal,olive}', '{ann,hal,olive}'],
  'Given a job with a tech, when the customer declines, then the same people get `estimate_declined`, and each notice pushes once'
);
select is(
  array[pg_temp.told(24)::text, pg_temp.told(25)::text],
  array_fill('{"hal estimate_approved","olive estimate_approved"}'::text, array[2]),
  'Given a job with no tech, or whose tech was removed, when the customer answers, then only the `job.view_all` holders are told'
);
select is(
  pg_temp.told(26),
  array['hal estimate_approved', 'olive estimate_approved'],
  'Given an owner who is also the job''s tech, when the customer answers, then they get one notice'
);
select is(
  pg_temp.told(27),
  array['ann estimate_approved', 'hal estimate_approved'],
  'Given the owner marks it by hand, when it is saved, then the tech and other `job.view_all` holders are told, and that owner is not'
);
select is(
  pg_temp.told(28),
  array['dan estimate_approved', 'dan estimate_declined', 'hal estimate_approved', 'hal estimate_declined',
        'olive estimate_approved', 'olive estimate_declined'],
  'Given a declined version 1 and an approved version 2, when both are answered, then there is one notice for each'
);

insert into answers values
  (0, pg_temp.api('ann', format('select messaging.set_setting(%L, ''estimate_approved'', false) ->> ''outcome''', pg_temp.a())));
insert into answers values (29, pg_temp.decide(29, 'approved'));
insert into answers values (30, pg_temp.decide(30, 'declined'));
select is(
  array[(select answer from answers where n = 0), pg_temp.told(29)::text, pg_temp.pushed(29)::text,
        (pg_temp.told(30))[1]],
  array['ok', '{"hal estimate_approved","olive estimate_approved"}', '{hal,olive}', 'ann estimate_declined'],
  'Given a person who turned `estimate_approved` off, when the customer approves, then they get no row and no push, and a decline still comes'
);

-- One hour around now, in the business's time.
insert into answers values
  (1, pg_temp.api('dan', format('select messaging.set_quiet_hours(%L, %L::time, %L::time) ->> ''outcome''', pg_temp.a(),
        date_trunc('minute', now() at time zone 'America/Chicago' - interval '30 minutes')::time,
        date_trunc('minute', now() at time zone 'America/Chicago' + interval '30 minutes')::time)));
insert into answers values (31, pg_temp.decide(31, 'approved'));
select is(
  array[(select answer from answers where n = 1), pg_temp.told(31)::text, pg_temp.pushed(31)::text],
  array['ok', '{"dan estimate_approved","hal estimate_approved","olive estimate_approved"}', '{hal,olive}'],
  'Given a tech in their quiet hours, when the customer approves, then they get the notice and no push'
);

-- Permissions --------------------------------------------------------------------------------------

select is(
  array[pg_temp.page(20) ->> 'outcome', pg_temp.email(20) ->> 'reason', pg_temp.decide(20, 'approved'),
        pg_temp.page(20, pg_temp.b()) ->> 'outcome'],
  array['not_found', 'not_found', 'not_found', 'found'],
  'Given an estimate of business B, when `messaging.estimate_page`, `messaging.estimate_email` or `jobs.decide_estimate` is asked with business A, then it answers not_found'
);

select is(
  array[pg_temp.api('olive', format('select messaging.estimate_email(%L, %L)::text', pg_temp.a(), pg_temp.est(1))),
        pg_temp.api('olive', format('select messaging.estimate_page(%L, %L)::text', pg_temp.a(), pg_temp.est(1)))],
  array['42501', '42501'],
  'Given a signed-in caller, when they run `messaging.estimate_email` or `messaging.estimate_page`, then it is refused with 42501'
);

select results_eq(
  $$select v.name::text,
           (select string_agg(r, ' ' order by r)
              from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r
             where has_function_privilege(r, p.oid, 'execute')), p.provolatile::text
      from (values ('estimate_email'), ('estimate_for_customer'), ('estimate_inbox'), ('estimate_page'),
                   ('notify_estimate_decided')) v(name)
      left join pg_proc p on p.proname = v.name
                         and p.pronamespace in ('jobs'::regnamespace, 'messaging'::regnamespace)
     order by 1$$,
  $$values ('estimate_email', 'jovi_api', 'v'), ('estimate_for_customer', null, 's'),
           ('estimate_inbox', 'jovi_api', 's'), ('estimate_page', 'jovi_api', 's'),
           ('notify_estimate_decided', null, 'v')$$,
  'Given anon, authenticated and service_role, when the grants are read, then they may run none of the new functions, and the reads change nothing (the email''s read keeps whom it is for, B532)'
);

-- A removed business -------------------------------------------------------------------------------

update identity.businesses set deleted_at = now() where id = pg_temp.b();
select is(
  array[pg_temp.page(20, pg_temp.b())::text, pg_temp.email(20, pg_temp.b()) ->> 'reason'],
  array['{"outcome": "not_found"}', 'not_found'],
  'Given a link of a removed business, when it is opened, then it answers not_found, as for no estimate, and no email goes out'
);

-- The API version from before this change ------------------------------------------------------------

set local jobs.emails_estimates = '';
select pg_temp.seed(n) from generate_series(34, 35) n;
update jobs.jobs set tech_id = pg_temp.person('ann') where id = pg_temp.job(34);
insert into answers values (34, pg_temp.by_hand('olive', 34, 'approved'));
select is(
  (select array[a.answer, e.status, j.quoted_price_cents::text, pg_temp.told(34)::text, pg_temp.pushed(34)::text]
     from answers a, jobs.estimates e, jobs.jobs j
    where a.n = 34 and e.id = pg_temp.est(34) and j.id = pg_temp.job(34)),
  array['decided', 'approved', '9743', '{}', '{}'],
  'Given the API version from before this change, when it marks an estimate by hand, then the decision is saved and nobody gets a notice it can''t read'
);

select pg_temp.version(55, 35, 2, pg_temp.est(35), null);
update identity.businesses set address_street = null, address_city = null, address_region = null,
       address_postal_code = null, address_country = null where id = pg_temp.a();
insert into answers values
  (55, pg_temp.api('olive', format('select jobs.send_estimate(%L, %L) ->> ''outcome''', pg_temp.a(), pg_temp.est(55))));
select is(
  (select array[a.answer, e.status] from answers a, jobs.estimates e where a.n = 55 and e.id = pg_temp.est(55)),
  array['sent', 'sent'],
  'Given that version and a business with no postal address, when it sends, then the estimate is marked sent as before'
);

select * from finish();
rollback;
