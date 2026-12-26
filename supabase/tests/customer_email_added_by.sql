-- B596 acceptance: the owner sees who added a customer's email (customers.by_id, `email_added_by`).
-- Spec: agent-os/specs/2026-12-25-2000-customer-email-added-by. An email the office typed (B699):
-- agent-os/specs/2026-12-26-1500-job-panel-refused
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- Each save here is its own request in life, but one transaction has one now(): the log needs an order.
alter table audit.log alter column occurred_at set default clock_timestamp();

-- Short ids: u('a', '1') a user, 'b' business, 'c' customer, 'd' job type, 'e' job, 'f' role.
create function pg_temp.u(kind text, n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8596-' || rpad(to_hex(ascii(kind)), 4, '0') || lpad(n, 8, '0'))::uuid
$$;

-- Key Pro (1): Olive (1) owns it, Dani (2) and Tom (3) are techs, and so are four more called Dani
-- Reyes, one for each way to go: turned off (4), removed (5), erased (6), account deleted (7).
-- Dani's Keys (2): Dani owns it.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n::text), '+1555596000' || n, now() from generate_series(1, 7) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n::text), '+1555596000' || n,
         case n when 1 then 'Olive' when 3 then 'Tom' else 'Dani Reyes' end
    from generate_series(1, 7) n;
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.u('b', '1'), 'Key Pro', 'America/Chicago', 40),
  (pg_temp.u('b', '2'), 'Dani''s Keys', 'America/Chicago', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('f', '11'), pg_temp.u('b', '1'), 'owner', 'Owner'),
  (pg_temp.u('f', '12'), pg_temp.u('b', '1'), 'technician', 'Technician'),
  (pg_temp.u('f', '21'), pg_temp.u('b', '2'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.u('b', b), pg_temp.u('f', b || '1'), key
    from unnest(array['1', '2']) b, identity.permissions
  union all
  select pg_temp.u('b', '1'), pg_temp.u('f', '12'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'job.add_own']) k;
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.u('b', '1'), pg_temp.u('a', n::text), pg_temp.u('f', case n when 1 then '11' else '12' end)
    from generate_series(1, 7) n
  union all
  select pg_temp.u('b', '2'), pg_temp.u('a', '2'), pg_temp.u('f', '21');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  select pg_temp.u('d', b), pg_temp.u('b', b), 'rekey', 'Rekey', 'key', 60 from unnest(array['1', '2']) b;

grant usage on schema extensions to jovi_api;

-- A query's answer run as the API for `person`, or {sqlstate} when it fails.
create function pg_temp.api(person text, statement text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u('a', person), 'role', 'authenticated')::text, true);
  set local role jovi_api;
  execute statement into result;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return result;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;

create function pg_temp.phone(n text) returns text language sql immutable as $$
  select '+1555596' || lpad(n, 4, '0')
$$;

-- `person` saves the email of job `n`, as the API does after a close or a new job.
create function pg_temp.save_email(person text, business text, n text, email text) returns jsonb
language sql as $$
  select pg_temp.api(person, format('select jobs.save_customer_email(%L, %L, %L)',
    pg_temp.u('b', business), pg_temp.u('e', n), email))
$$;

-- `person` closes job `n` of `customer` in Key Pro with an email. A customer not there yet has none.
create function pg_temp.closes(person text, n text, customer text, email text) returns jsonb
language plpgsql as $$
begin
  insert into customers.customers (id, business_id, phone, name, last_address, job_count)
  values (pg_temp.u('c', customer), pg_temp.u('b', '1'), pg_temp.phone(customer), 'Carla', '1 Main St', 1)
  on conflict (id) do nothing;
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id,
                         amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                         business_share_cents, closed_at, closed_by)
  values (pg_temp.u('e', n), pg_temp.u('b', '1'), pg_temp.u('c', customer), pg_temp.u('d', '1'),
          '1 Main St', pg_temp.u('a', '1'), 'done', pg_temp.u('a', person), 10000, 'cash', 'tech', 40,
          4000, 6000, now(), pg_temp.u('a', person));
  return pg_temp.save_email(person, '1', n, email);
end
$$;

-- A tech adds job `n` in Key Pro.
create function pg_temp.adds(person text, n text, phone text, email text) returns jsonb language sql as $$
  select pg_temp.api(person, format(
    'select jobs.add_own_job(new_id => %L, business => %L, customer_phone => %L, customer_name => null,
       customer_email => %L, job_address => %L, job_type => %L, scheduled => null, quoted_cents => null,
       job_notes => null, fields => %L, allow_open_job => true, place => null)',
    pg_temp.u('e', n), pg_temp.u('b', '1'), phone, email, '1 Typed St', pg_temp.u('d', '1'), '{}'))
$$;

-- An owner creates job `n` with an email.
create function pg_temp.creates(person text, business text, n text, phone text, email text) returns jsonb
language plpgsql as $$
begin
  perform pg_temp.api(person, format(
    'select jobs.create_job(new_id => %L, business => %L, customer_phone => %L, customer_name => null,
       job_address => %L, job_type => %L, scheduled => null, is_urgent => false, quoted_cents => null,
       lead => null, job_notes => null, fields => %L, allow_open_job => true)',
    pg_temp.u('e', n), pg_temp.u('b', business), phone, '1 Main St', pg_temp.u('d', business), '{}'));
  return pg_temp.save_email(person, business, n, email);
end
$$;

create function pg_temp.edits(customer text, changes text) returns jsonb language sql as $$
  select pg_temp.api('1', format('select customers.edit(%L, %L, %L)',
    pg_temp.u('b', '1'), pg_temp.u('c', customer), changes))
$$;

-- "email, email_added_by" of the card as its owner reads it; 'no field' while the card has none.
create function pg_temp.card(phone text, business text default '1', person text default '1') returns text
language sql as $$
  select concat_ws(', ', coalesce(a ->> 'email', a ->> 'sqlstate', 'no email'),
                   coalesce((a -> 'email_added_by')::text, 'no field'))
    from customers.customers c,
         pg_temp.api(person, format('select customers.by_id(%L, %L)', c.business_id, c.id)) a
   where c.business_id = pg_temp.u('b', card.business) and c.phone = card.phone
$$;

-- Who typed it

do $$ begin perform pg_temp.closes('2', '101', '1', 'dani@example.com'); end $$;
select is(pg_temp.card(pg_temp.phone('1')), 'dani@example.com, {"name": "Dani Reyes"}',
  'Given a customer with no email, when Dani closes their job with one, then the card''s email_added_by is Dani Reyes');

insert into customers.customers (id, business_id, phone, name, last_address, job_count)
values (pg_temp.u('c', '2'), pg_temp.u('b', '1'), pg_temp.phone('2'), 'Carla', '1 Main St', 1);
do $$ begin perform pg_temp.adds('2', '201', pg_temp.phone('2'), 'dani@example.com'); end $$;
select is(pg_temp.card(pg_temp.phone('2')), 'dani@example.com, {"name": "Dani Reyes"}',
  'Given Dani adds a job with an email for a customer with none, then it is Dani Reyes');

-- Dani's add made this customer, so the log names Dani on the row all the same.
do $$ begin perform pg_temp.adds('2', '301', pg_temp.phone('3'), null); end $$;
select is(pg_temp.card(pg_temp.phone('3')), 'no email, null',
  'Given a customer with no email, then it is null');

do $$ begin
  perform pg_temp.creates('1', '1', '401', pg_temp.phone('4'), 'olive@example.com');
  perform pg_temp.closes('1', '501', '5', 'olive@example.com');
  perform pg_temp.closes('1', '601', '6', null);
  perform pg_temp.edits('6', '{"email": "olive@example.com"}');
end $$;
select is(array[pg_temp.card(pg_temp.phone('4')), pg_temp.card(pg_temp.phone('5')),
                pg_temp.card(pg_temp.phone('6'))],
  array_fill('olive@example.com, null'::text, array[3]),
  'Given Olive typed the email, on a new job, at a close or in an edit, then it is null');

-- What comes after

do $$ begin
  perform pg_temp.closes('2', '701', '7', 'dani@example.com');
  perform pg_temp.edits('7', '{"name": "Carla Ruiz"}');
end $$;
select is(pg_temp.card(pg_temp.phone('7')), 'dani@example.com, {"name": "Dani Reyes"}',
  'Given Dani typed it, when Olive changes only the name, then it is still Dani Reyes');
do $$ begin perform pg_temp.edits('7', '{"email": "real@example.com"}'); end $$;
select is(pg_temp.card(pg_temp.phone('7')), 'real@example.com, null',
  'Given Dani typed it, when Olive replaces it, then it is null');

do $$ begin
  perform pg_temp.closes('2', '801', '8', 'dani@example.com');
  perform pg_temp.closes('3', '802', '8', 'tom@example.com');
end $$;
select is(pg_temp.card(pg_temp.phone('8')), 'dani@example.com, {"name": "Dani Reyes"}',
  'Given Dani typed it, when another tech closes a later job with another email, then it is still Dani Reyes');

do $$ begin
  perform pg_temp.adds('3', '901', pg_temp.phone('9'), 'tom@example.com');
  perform pg_temp.adds('2', '902', pg_temp.phone('9'), 'dani@example.com');
  perform pg_temp.api('3', format('select jobs.undo_own_job(business => %L, job => %L)',
                                  pg_temp.u('b', '1'), pg_temp.u('e', '901')));
end $$;
select is(pg_temp.card(pg_temp.phone('9')), 'dani@example.com, {"name": "Dani Reyes"}',
  'Given Tom''s and Dani''s added jobs both had an email, when Tom undoes his and Dani''s email takes its place, then it is Dani Reyes, not Tom');

-- Tom's add made this customer, so its id is not one of ours.
create function pg_temp.edits_9(changes text) returns jsonb language sql as $$
  select pg_temp.api('1', format('select customers.edit(%L, %L, %L)', c.business_id, c.id, changes))
    from customers.customers c
   where c.business_id = pg_temp.u('b', '1') and c.phone = pg_temp.phone('9')
$$;
do $$ begin perform pg_temp.edits_9('{"email": "dani@example.com"}'); end $$;
select is(pg_temp.card(pg_temp.phone('9')), 'dani@example.com, {"name": "Dani Reyes"}',
  'Given Dani''s email came back with Tom''s undo, when Olive saves that same email, then it is still Dani Reyes');
do $$ begin perform pg_temp.edits_9('{"email": "real@example.com"}'); end $$;
select is(pg_temp.card(pg_temp.phone('9')), 'real@example.com, null',
  'Given Dani''s email came back with Tom''s undo, when Olive replaces it, then it is null');

-- The person is gone

do $$ begin
  perform pg_temp.closes(n::text, '100' || n, '1' || n, 'dani@example.com') from generate_series(4, 7) n;
end $$;
update identity.memberships set active = false where user_id = pg_temp.u('a', '4');
update identity.memberships set active = false, deleted_at = now() where user_id = pg_temp.u('a', '5');
select is(array[pg_temp.card(pg_temp.phone('14')), pg_temp.card(pg_temp.phone('15'))],
  array_fill('dani@example.com, {"name": "Dani Reyes"}'::text, array[2]),
  'Given Dani typed it, when Dani is turned off or removed from the team, then it is still Dani Reyes');

select is(
  array[pg_temp.api('1', format('select identity.erase_member(%L, %L)',
                                pg_temp.u('b', '1'), pg_temp.u('a', '6'))) ->> 'outcome',
        pg_temp.card(pg_temp.phone('16'))],
  array['erased', 'dani@example.com, {"name": null}'],
  'Given Dani typed it, when Dani is erased, then it is there with a null name');
do $$ begin perform pg_temp.api('7', 'select identity.delete_my_account(true)'); end $$;
select is(pg_temp.card(pg_temp.phone('17')), 'dani@example.com, {"name": null}',
  'Given Dani typed it, when Dani deletes their account, then it is there with a null name');

-- The office person is gone (B699)

-- An office role that creates jobs in each business, and six people called Olga with it in Key Pro, one
-- for each way to go: turned off (21), removed (22), erased (23), account deleted (24), back as a tech
-- (25). Olga (26) is a tech in Key Pro and has the office role in Dani's Keys.
insert into identity.roles (id, business_id, key, name)
  select pg_temp.u('f', b || '3'), pg_temp.u('b', b), 'office', 'Office' from unnest(array['1', '2']) b;
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.u('b', b), pg_temp.u('f', b || '3'), k
    from unnest(array['1', '2']) b, unnest(array['job.create', 'job.view_all', 'customer.view']) k;
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n::text), '+155559601' || n, now() from generate_series(21, 26) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n::text), '+155559601' || n, 'Olga' from generate_series(21, 26) n;
-- From yesterday, so a membership made here is the newer one.
insert into identity.memberships (business_id, user_id, role_id, created_at)
  select pg_temp.u('b', '1'), pg_temp.u('a', n::text), pg_temp.u('f', case n when 26 then '12' else '13' end),
         now() - interval '1 day'
    from generate_series(21, 26) n;
insert into identity.memberships (business_id, user_id, role_id)
values (pg_temp.u('b', '2'), pg_temp.u('a', '26'), pg_temp.u('f', '23'));

-- Olga `n` types the email of customer `n` on a new job.
do $$ begin
  perform pg_temp.creates(n::text, '1', '20' || n, pg_temp.phone(n::text), 'olga@example.com')
     from generate_series(21, 25) n;
end $$;
create function pg_temp.leaves(n text) returns void language sql as $$
  update identity.memberships set active = false, deleted_at = now()
   where user_id = pg_temp.u('a', n) and deleted_at is null
$$;

update identity.memberships set active = false where user_id = pg_temp.u('a', '21');
do $$ begin perform pg_temp.leaves('22'); end $$;
select is(array[pg_temp.card(pg_temp.phone('21')), pg_temp.card(pg_temp.phone('22'))],
  array_fill('olga@example.com, null'::text, array[2]),
  'Given Olga typed the email, when she is turned off or removed from the team, then email_added_by is null');

select is(
  array[pg_temp.api('1', format('select identity.erase_member(%L, %L)',
                                pg_temp.u('b', '1'), pg_temp.u('a', '23'))) ->> 'outcome',
        pg_temp.api('24', 'select identity.delete_my_account(true)') ->> 'outcome',
        pg_temp.card(pg_temp.phone('23')), pg_temp.card(pg_temp.phone('24'))],
  array['erased', 'deleted', 'olga@example.com, null', 'olga@example.com, null'],
  'Given Olga typed the email, when she is erased or deletes her account, then it is null');

-- A guard: it holds today. Both an email from her time in the office and one she types as a tech.
do $$ begin
  perform pg_temp.leaves('25');
  insert into identity.memberships (business_id, user_id, role_id)
  values (pg_temp.u('b', '1'), pg_temp.u('a', '25'), pg_temp.u('f', '12'));
  perform pg_temp.closes('25', '2027', '27', 'olga@example.com');
end $$;
select is(array[pg_temp.card(pg_temp.phone('25')), pg_temp.card(pg_temp.phone('27'))],
  array_fill('olga@example.com, {"name": "Olga"}'::text, array[2]),
  'Given Olga was removed and came back as a tech, then an email she typed names her');

-- Permissions

-- A guard: it holds today. Her ended office role in B is the newest one of all.
do $$ begin
  perform pg_temp.closes('26', '2026', '26', 'olga@example.com');
  perform pg_temp.leaves('26');
end $$;
select is(pg_temp.card(pg_temp.phone('26')), 'olga@example.com, {"name": "Olga"}',
  'Given Olga had an office role in B and was a tech in A, then A''s customer still names her');

do $$ begin perform pg_temp.creates('2', '2', '1801', pg_temp.phone('1'), 'dani@example.com'); end $$;
select is(array[pg_temp.card(pg_temp.phone('1')), pg_temp.card(pg_temp.phone('1'), '2', '2')],
  array['dani@example.com, {"name": "Dani Reyes"}', 'dani@example.com, null'],
  'Given Dani is a tech in A and an owner in B, when Dani types an email in each, then only A''s customer names Dani');

-- Who may run a function; null while it does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    array(select r from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
           where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE'))
  end
$$;
select is(pg_temp.runners('customers.email_added_by(customers.customers)'), '{}'::text[],
  'Given a signed-in person or jovi_api at the database, when they call customers.email_added_by, then it is refused');
select is(pg_temp.runners('jobs.email_filled_by(uuid,uuid,timestamp with time zone)'), '{}'::text[],
  'Given a signed-in person or jovi_api at the database, when they call jobs.email_filled_by, then it is refused');

select is(pg_temp.runners('identity.last_role_can(uuid,uuid,text)'), '{}'::text[],
  'Given a signed-in person or jovi_api at the database, when they call identity.last_role_can, then it is refused');

-- Last: it changes the role of every tech.
insert into identity.role_permissions (business_id, role_id, permission_key)
values (pg_temp.u('b', '1'), pg_temp.u('f', '12'), 'job.create');
select is(pg_temp.card(pg_temp.phone('1')), 'dani@example.com, null',
  'Given Dani typed it, when Dani''s role gets job.create, then it is null');

select * from finish();
rollback;
