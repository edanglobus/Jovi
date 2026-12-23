-- B533 acceptance in the database: an estimate link works only while the address it was mailed to is
-- the customer's saved email.
-- Spec: agent-os/specs/2026-12-23-2046-estimate-link-email
-- The links, the listener and the races are in apps/api/.../estimate.page.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);
set local jobs.emails_estimates = 'on';

-- Fixtures, written as the database owner. Olive owns Key Pro, Bob owns Bob Locks.
create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-000000533' || tag)::uuid $$;
create function pg_temp.a() returns uuid language sql immutable as $$ select pg_temp.id('00a') $$;
create function pg_temp.b() returns uuid language sql immutable as $$ select pg_temp.id('00b') $$;
create function pg_temp.job(n int) returns uuid language sql immutable as $$
  select pg_temp.id('1' || lpad(n::text, 2, '0')) $$;
create function pg_temp.est(n int) returns uuid language sql immutable as $$
  select pg_temp.id('2' || lpad(n::text, 2, '0')) $$;
create function pg_temp.customer(n int) returns uuid language sql immutable as $$
  select pg_temp.id('3' || lpad(n::text, 2, '0')) $$;
create function pg_temp.hash(email text) returns text language sql immutable as $$
  select encode(sha256(convert_to(email, 'UTF8')), 'hex') $$;
-- The hash in the link of estimate n: the address it was mailed to.
create function pg_temp.first(n int) returns text language sql immutable as $$
  select pg_temp.hash('customer' || n || '@example.com') $$;

insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('0a0'), '+15550533010', now()), (pg_temp.id('0b0'), '+15550533020', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('0a0'), '+15550533010', 'Olive'), (pg_temp.id('0b0'), '+15550533020', 'Bob');
insert into identity.businesses (id, name, time_zone, phone, address_street, address_city, address_region,
                                 address_postal_code, address_country) values
  (pg_temp.a(), 'Key Pro', 'America/Chicago', '+15125550100', '100 Congress Ave', 'Austin', 'TX', '78701', 'US'),
  (pg_temp.b(), 'Bob Locks', 'America/Chicago', '+15125550200', '1 Elm St', 'Dallas', 'TX', '75001', 'US');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.a(), 'owner', 'Owner'), (pg_temp.id('bd0'), pg_temp.b(), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.a(), pg_temp.id('ad0'), key from identity.permissions
  union all select pg_temp.b(), pg_temp.id('bd0'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.a(), pg_temp.id('0a0'), pg_temp.id('ad0')), (pg_temp.b(), pg_temp.id('0b0'), pg_temp.id('bd0'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0e1'), pg_temp.a(), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.id('0e2'), pg_temp.b(), 'rekey', 'Rekey', 'key', 60);

-- Job n of customer n (customer<n>@example.com) with estimate n, $97.43, sent at `sent_at`.
create function pg_temp.seed(n int, business uuid default pg_temp.a(), sent_at timestamptz default now())
returns void language plpgsql as $$
declare
  owner uuid := pg_temp.id(case when business = pg_temp.a() then '0a0' else '0b0' end);
begin
  insert into customers.customers (id, business_id, phone, name, email, last_address, job_count)
  values (pg_temp.customer(n), business, '+155553300' || lpad(n::text, 2, '0'), 'Sarah Miller',
          'customer' || n || '@example.com', '12 Oak St', 1);
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, quoted_price_cents)
  values (pg_temp.job(n), business, pg_temp.customer(n),
          pg_temp.id(case when business = pg_temp.a() then '0e1' else '0e2' end), '12 Oak St, Austin', owner, 13000);
  insert into jobs.estimates (id, business_id, job_id, number, version, status, tax_basis_points, valid_days,
                              note, subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.est(n), business, pg_temp.job(n), 1000 + n, 1, 'draft', 825, 30, 'Side door', 9000, 743, 9743, owner);
  insert into jobs.estimate_lines (business_id, estimate_id, position, text, quantity, unit_cents, total_cents)
  values (business, pg_temp.est(n), 1, 'Rekey cylinder', 2, 4500, 9000);
  update jobs.estimates e set status = 'sent', sent_at = seed.sent_at, valid_until = seed.sent_at + interval '30 days'
   where e.id = pg_temp.est(n);
end
$$;
create function pg_temp.save_email(n int, email text) returns void language sql as $$
  update customers.customers c set email = save_email.email where c.id = pg_temp.customer(n) $$;

grant usage on schema extensions to jovi_api;

-- Runs one call as a role, for a person or with no caller (null). Its answer as text, or the
-- SQLSTATE; a missing function answers 42883, so each line fails alone.
create function pg_temp.as_role(role_name text, person uuid, stmt text) returns text language plpgsql as $$
declare
  result text;
begin
  perform set_config('request.jwt.claims', case when person is null then '' else
    json_build_object('sub', person, 'role', 'authenticated')::text end, true);
  execute format('set local role %I', role_name);
  execute stmt into result;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return result;
exception when others then
  reset role;
  return sqlstate;
end
$$;
-- The page as a link with this hash opens it. The hash is always passed, null too.
create function pg_temp.page(n int, inbox text, business uuid default pg_temp.a()) returns jsonb
language sql as $$
  select case when a like '{%' then a::jsonb else jsonb_build_object('outcome', a) end
    from (select pg_temp.as_role('jovi_api', null, format('select messaging.estimate_page(%L, %L, %L)::text',
                                                          business, pg_temp.est(n), inbox)) as a) x $$;
create function pg_temp.decide(n int, decision text, inbox text, business uuid default pg_temp.a()) returns text
language sql as $$
  select case when a like '{%' then a::jsonb ->> 'outcome' else a end
    from (select pg_temp.as_role('jovi_api', null, format('select jobs.decide_estimate(%L, %L, %L, %L)::text',
                                                          business, pg_temp.est(n), decision, inbox)) as a) x $$;
-- The rule itself, as the database owner: no role may run it.
create function pg_temp.still(n int, inbox text, business uuid default pg_temp.a()) returns text
language plpgsql as $$
declare
  result text;
begin
  execute format('select messaging.still_sent_to(%L, %L, %L)::text', business, pg_temp.customer(n), inbox)
     into result;
  return result;
exception when others then
  return sqlstate;
end
$$;
-- Everything a decision could have changed on job n.
create function pg_temp.everything(n int) returns text language sql as $$
  select jsonb_build_array(
    (select to_jsonb(e) from jobs.estimates e where e.id = pg_temp.est(n)),
    (select to_jsonb(j) from jobs.jobs j where j.id = pg_temp.job(n)),
    (select count(*) from platform.outbox), (select count(*) from messaging.notifications))::text $$;

-- 1 to 9 open and 10 expired, of Key Pro; 20 of Bob Locks.
select pg_temp.seed(n) from generate_series(1, 9) n;
select pg_temp.seed(10, sent_at => now() - interval '31 days');
select pg_temp.seed(20, pg_temp.b());

-- The rule -----------------------------------------------------------------------------------------

select is(
  array[pg_temp.still(1, pg_temp.first(1)), pg_temp.still(1, pg_temp.hash('other@example.com')),
        pg_temp.still(1, null), pg_temp.still(1, ''), pg_temp.still(1, pg_temp.first(1), pg_temp.b())],
  array['true', 'false', 'true', 'false', 'false'],
  'Given a hash, when messaging.still_sent_to is asked, then only the saved email''s own hash or none at all is true, and never for another business'
);

select is(
  (pg_temp.as_role('jovi_api', null, format('select messaging.estimate_email(%L, %L)::text',
                                            pg_temp.a(), pg_temp.est(1)))::jsonb) ->> 'inbox',
  pg_temp.first(1),
  'Given an open estimate, when messaging.estimate_email is asked, then inbox is the hash of the address it answers'
);

-- The page -----------------------------------------------------------------------------------------

create temp table pages (name text primary key, answer jsonb) on commit drop;
insert into pages values ('before', pg_temp.page(2, pg_temp.first(2)));
select pg_temp.save_email(2, 'corrected@example.com');
insert into pages values ('corrected', pg_temp.page(2, pg_temp.first(2))),
                         ('new link', pg_temp.page(2, pg_temp.hash('corrected@example.com')));
select pg_temp.save_email(2, null);
insert into pages values ('cleared', pg_temp.page(2, pg_temp.first(2))),
                         ('cleared, new link', pg_temp.page(2, pg_temp.hash('corrected@example.com')));
select pg_temp.save_email(2, 'customer2@example.com');
insert into pages values ('set back', pg_temp.page(2, pg_temp.first(2)));

select is(
  (select jsonb_object_agg(name, answer ->> 'outcome') from pages),
  '{"before": "found", "corrected": "closed", "new link": "found", "cleared": "closed",
    "cleared, new link": "closed", "set back": "found"}'::jsonb,
  'Given a sent estimate, when the email is corrected, cleared or set back, then its link is closed, closed, and works again'
);

select is(
  (select array[answer ->> 'outcome', (answer = pg_temp.page(10, pg_temp.first(10)))::text]
     from pages where name = 'corrected'),
  array['closed', 'true'],
  'Given a closed link, when it is compared with the link of an expired estimate of that business, then the answers are the same'
);

update customers.customers set name = 'Sara Miler', phone = '+15555330099', last_address = '14 Oak St'
 where id = pg_temp.customer(1);
select is(
  array[pg_temp.page(1, pg_temp.first(1)) ->> 'status',
        pg_temp.page(1, encode(messaging.email_hash('  Customer1@EXAMPLE.com '), 'hex')) ->> 'status'],
  array['sent', 'sent'],
  'Given an edit of only name, phone or address, or an address in other case or with spaces, when the link is opened, then it still can be decided'
);

create temp table steps (name text primary key, answer text) on commit drop;
insert into steps values ('decided', pg_temp.decide(3, 'approved', pg_temp.first(3)));
select pg_temp.save_email(3, 'corrected@example.com');
select is(
  (select array[s.answer, pg_temp.page(3, pg_temp.first(3)) ->> 'outcome', e.status, j.quoted_price_cents::text]
     from steps s, jobs.estimates e, jobs.jobs j
    where s.name = 'decided' and e.id = pg_temp.est(3) and j.id = pg_temp.job(3)),
  array['decided', 'closed', 'approved', '9743'],
  'Given an estimate approved by link, when the email is corrected, then the link is closed, and the decision and the job''s price stay'
);

-- The second press of a page read before the correction: its answer would show the name and the price.
create temp table pressed on commit drop as select pg_temp.everything(3) as before;
select is(
  array[pg_temp.decide(3, 'approved', pg_temp.first(3)),
        pg_temp.decide(3, 'approved', pg_temp.hash('corrected@example.com')),
        pg_temp.decide(3, 'approved', null),
        (select (pg_temp.everything(3) = before)::text from pressed)],
  array['email_changed', 'decided', 'decided', 'true'],
  'Given an estimate approved by link and then a corrected email, when the same press comes again, then it answers email_changed and nothing changes; the new address''s link and one with no address still answer decided'
);

-- An erased customer has no email and no contact.
update customers.customers set phone = null, name = null, last_address = null, email = null, deleted_at = now()
 where id = pg_temp.customer(4);
select is(
  array[pg_temp.page(4, pg_temp.first(4))::text, pg_temp.page(4, null)::text],
  array_fill('{"outcome": "not_found"}'::text, array[2]),
  'Given an erased customer, when their link is opened, then it answers not_found as before, not closed'
);

-- The decision -------------------------------------------------------------------------------------

select pg_temp.save_email(5, 'corrected@example.com');
select pg_temp.save_email(6, null);
create temp table kept on commit drop as select n, pg_temp.everything(n) as before from generate_series(5, 6) n;
insert into steps values
  ('corrected, approve', pg_temp.decide(5, 'approved', pg_temp.first(5))),
  ('corrected, decline', pg_temp.decide(5, 'declined', pg_temp.first(5))),
  ('cleared, approve', pg_temp.decide(6, 'approved', pg_temp.first(6)));
select is(
  (select jsonb_object_agg(name, answer) from steps where name <> 'decided'),
  '{"corrected, approve": "email_changed", "corrected, decline": "email_changed",
    "cleared, approve": "email_changed"}'::jsonb,
  'Given a page that was read as open, when the email is corrected before the decision is saved, then `jobs.decide_estimate` answers email_changed'
);
select is(
  (select array_agg(pg_temp.everything(n) = before order by n) from kept)
    || (select array_agg(answer = 'email_changed') from steps where name <> 'decided'),
  array_fill(true, array[5]),
  'Given `jobs.decide_estimate` answers email_changed, when the estimate, the job, the outbox and the notices are read, then nothing changed'
);
select is(
  pg_temp.decide(5, 'approved', pg_temp.hash('corrected@example.com')),
  'decided',
  'Given a corrected email, when the link of the new address approves, then it is decided'
);

-- Links and API versions from before this change ----------------------------------------------------

select pg_temp.save_email(7, 'corrected@example.com');
select is(
  array[pg_temp.page(7, null) ->> 'outcome', pg_temp.decide(7, 'approved', null)],
  array['found', 'decided'],
  'Given a link with no address in it (mailed before this change), when the email is corrected, then it works as before'
);

select pg_temp.save_email(8, 'corrected@example.com');
select is(
  array[
    -- With the hash it is closed, so the old calls below do skip the new check.
    pg_temp.page(8, pg_temp.first(8)) ->> 'outcome',
    pg_temp.as_role('jovi_api', null, format('select messaging.estimate_page(%L, %L) ->> ''outcome''',
                                             pg_temp.a(), pg_temp.est(8))),
    pg_temp.as_role('jovi_api', null, format('select jobs.decide_estimate(%L, %L, ''approved'') ->> ''outcome''',
                                             pg_temp.a(), pg_temp.est(8)))],
  array['closed', 'found', 'decided'],
  'Given the API version before this one, when it calls `estimate_page` with two arguments and `decide_estimate` with three, then both answer as before'
);

-- Permissions --------------------------------------------------------------------------------------

select is(
  array[
    pg_temp.as_role('jovi_api', pg_temp.id('0a0'), format('select messaging.estimate_page(%L, %L, %L)::text',
                                                          pg_temp.a(), pg_temp.est(1), pg_temp.first(1))),
    pg_temp.as_role('jovi_api', pg_temp.id('0a0'), format('select jobs.decide_estimate(%L, %L, ''approved'', %L)::text',
                                                          pg_temp.a(), pg_temp.est(1), pg_temp.first(1)))],
  array['42501', '42501'],
  'Given a signed-in caller, when they call `estimate_page` or `decide_estimate` with an address hash, then 42501'
);

select results_eq(
  $$select v.name::text, pg_get_function_identity_arguments(p.oid),
           (select string_agg(r, ' ' order by r)
              from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r
             where has_function_privilege(r, p.oid, 'execute'))
      from (values ('decide_estimate'), ('estimate_page'), ('still_sent_to')) v(name)
      left join pg_proc p on p.proname = v.name
                         and p.pronamespace in ('jobs'::regnamespace, 'messaging'::regnamespace)
     order by 1, 2$$,
  $$values ('decide_estimate', 'business uuid, estimate_id uuid, decision text, inbox text', 'jovi_api'),
           ('estimate_page', 'business uuid, estimate_id uuid, inbox text', 'jovi_api'),
           ('still_sent_to', 'business uuid, customer uuid, inbox text', null)$$,
  'Given the functions, when their grants are read, then only `jovi_api` may run `estimate_page` and `decide_estimate`, each in one version, and no role may run `still_sent_to`'
);

-- Bob's customer has the address A's link was mailed to, then another one.
select pg_temp.save_email(20, 'customer9@example.com');
insert into steps values ('same email at B', pg_temp.page(9, pg_temp.first(9)) ->> 'outcome');
select pg_temp.save_email(20, 'corrected@example.com');
insert into steps values
  ('other email at B', pg_temp.page(9, pg_temp.first(9)) ->> 'outcome'),
  ('B asks for A''s', pg_temp.page(9, pg_temp.first(9), pg_temp.b()) ->> 'outcome'),
  ('B decides A''s', pg_temp.decide(9, 'approved', pg_temp.first(9), pg_temp.b()));
select is(
  (select jsonb_object_agg(name, answer) from steps where name like '%B%'),
  '{"same email at B": "found", "other email at B": "found", "B asks for A''s": "not_found",
    "B decides A''s": "not_found"}'::jsonb,
  'Given a link of business A, when business B saves the same or another email on its own customer, then A''s link does not change'
);

select * from finish();
rollback;
