-- B738 acceptance W1 to W5 and W16: what was paid is the price and the tax, in jobs.customer_spent,
-- jobs.board_row and jobs.board_at. Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b738.md
-- B800 K1, K2 and K4 (b800.md): Booked today counts the tax of done jobs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Short ids: u('a','1') is a user, 'b' business, 'c' customer, 'd' job type, 'e' job, 'f' role.
create function pg_temp.u(kind text, n text) returns uuid language sql as $$
  select ('00000000-0000-0000-073' || kind || '-' || lpad(n, 12, '0'))::uuid
$$;

-- Olive (1) owns A, Mike (2) is its tech, Bob (3) owns B.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n), '+1555738000' || n, now() from unnest(array['1', '2', '3']) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555738000' || n, nm
    from unnest(array['1', '2', '3'], array['Olive', 'Mike', 'Bob']) as t(n, nm);
insert into identity.businesses (id, name, time_zone, default_tech_percent)
  select pg_temp.u('b', n), 'Locks ' || n, 'America/Chicago', 40 from unnest(array['1', '2']) n;
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('f', '11'), pg_temp.u('b', '1'), 'owner', 'Owner'),
  (pg_temp.u('f', '12'), pg_temp.u('b', '1'), 'technician', 'Technician'),
  (pg_temp.u('f', '21'), pg_temp.u('b', '2'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.u('b', '1'), pg_temp.u('f', '11'), key from identity.permissions
  union all
  select pg_temp.u('b', '2'), pg_temp.u('f', '21'), key from identity.permissions
  union all
  select pg_temp.u('b', '1'), pg_temp.u('f', '12'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.u('b', '1'), pg_temp.u('a', '1'), pg_temp.u('f', '11')),
  (pg_temp.u('b', '1'), pg_temp.u('a', '2'), pg_temp.u('f', '12')),
  (pg_temp.u('b', '2'), pg_temp.u('a', '3'), pg_temp.u('f', '21'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  select pg_temp.u('d', n), pg_temp.u('b', n), 'car_lockout', 'Car lockout', 'car', 30
    from unnest(array['1', '2']) n;
-- 11 Maria of A, 21 the same phone in B.
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.u('c', '11'), pg_temp.u('b', '1'), '+15557381111', 'Maria Lopez', '1 Main St', 5),
  (pg_temp.u('c', '21'), pg_temp.u('b', '2'), '+15557381111', 'Maria Lopez', '1 Main St', 1);

create function pg_temp.job(code text, n text) returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, scheduled_at,
                         quoted_price_cents)
  values (pg_temp.u('e', code), pg_temp.u('b', n), pg_temp.u('c', n || '1'), pg_temp.u('d', n), '1 Main St',
          pg_temp.u('a', case n when '1' then '1' else '3' end), now(), 12000)
$$;
-- Closed now by Mike (A) or Bob (B), with a tax rate or none.
create function pg_temp.finish(code text, cents bigint, rate integer default null) returns void
language plpgsql as $$
declare who uuid;
begin
  select pg_temp.u('a', case when j.business_id = pg_temp.u('b', '1') then '2' else '3' end) into who
    from jobs.jobs j where j.id = pg_temp.u('e', code);
  update jobs.jobs set status = 'accepted', tech_id = who where id = pg_temp.u('e', code);
  update jobs.jobs set status = 'on_the_way' where id = pg_temp.u('e', code);
  update jobs.jobs set status = 'arrived' where id = pg_temp.u('e', code);
  update jobs.jobs set status = 'done', amount_cents = cents, payment_method = 'cash', paid_to = 'tech',
         tech_percent = 40, tech_share_cents = cents * 40 / 100,
         business_share_cents = cents - cents * 40 / 100, tax_basis_points = rate,
         tax_cents = (cents * rate + 5000) / 10000, tech_shares_tax = false,
         closed_at = now(), closed_by = who
   where id = pg_temp.u('e', code);
end $$;

-- A: 101 done $100 at 8%, 102 done $50 with no tax, 103 done and deleted, 104 canceled, 105 open.
-- B: 201 done $70 at 8%.
select pg_temp.job(code, '1') from unnest(array['101', '102', '103', '104', '105']) code;
select pg_temp.job('201', '2');
select pg_temp.finish('101', 10000, 800);
select pg_temp.finish('102', 5000);
select pg_temp.finish('103', 2000, 800);
update jobs.jobs set deleted_at = now() where id = pg_temp.u('e', '103');
update jobs.jobs set status = 'canceled', tax_basis_points = 800, closed_at = now(),
       closed_by = pg_temp.u('a', '1'), cancel_reason = 'Customer called off' where id = pg_temp.u('e', '104');
update jobs.jobs set tax_basis_points = 800 where id = pg_temp.u('e', '105');
select pg_temp.finish('201', 7000, 800);
grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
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
create function pg_temp.spent(n text) returns bigint language sql as $$
  select spent_cents from jobs.customer_spent(pg_temp.u('b', n), array[pg_temp.u('c', '11'), pg_temp.u('c', '21')])
$$;
-- One job's tax_cents on the board as JSON: 'missing' without the key.
create function pg_temp.tax_of(board jsonb, code text) returns text language sql as $$
  select coalesce((select case when r ? 'tax_cents' then (r -> 'tax_cents')::text else 'missing' end
                     from jsonb_array_elements((board -> 'open_now') || (board -> 'today') || (board -> 'closed')) r
                    where (r ->> 'id')::uuid = pg_temp.u('e', code)), 'not on the board')
$$;

-- W5: run as the database owner.
select is(
  (select coalesce(string_agg(f || ':' || r, ',' order by f, r), 'none')
     from unnest(array['jobs.customer_spent(uuid, uuid[])', 'jobs.board_row(jobs.jobs)',
                       'jobs.board_at(uuid, timestamptz)']) f,
          unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
    where has_function_privilege(r, f::regprocedure, 'EXECUTE')),
  'none',
  'W5. Given the migration ran, then no API role can call the three functions directly'
);

-- W1, W2
select is(pg_temp.spent('1'), 15800::bigint,
  'W1. Given a customer with a taxed done job and one closed without tax, then jobs.customer_spent is both amounts and the tax');
select is(pg_temp.spent('2'), 7560::bigint,
  'W2. Given a deleted, a canceled, an open or another business''s job, then it adds nothing to what the customer spent');

-- W3
create temp table b as
  select jobs.board_at(pg_temp.u('b', '1'), now()) as board;
select is((select pg_temp.tax_of(board, '101') from b), '800',
  'W3. Given the board, then a done job with tax has its tax_cents');
select is((select pg_temp.tax_of(board, '102') from b), '0',
  'W3. Given the board, then a done job without tax has tax_cents 0');
select is((select pg_temp.tax_of(board, '105') || ',' || pg_temp.tax_of(board, '104') from b), 'null,null',
  'W3. Given the board, then an open or canceled job has tax_cents null');

-- W1, W4, through the granted doors.
select pg_temp.as_caller(pg_temp.u('a', '1'));
select is(
  (select i ->> 'spent_cents'
     from jsonb_array_elements(customers.search(pg_temp.u('b', '1'), null, null, null, null, 50) -> 'items') i),
  '15800',
  'W1. Given a customer with a taxed done job, then customers.search answers the same sum'
);
select is(customers.by_id(pg_temp.u('b', '1'), pg_temp.u('c', '11')) ->> 'spent_cents', '15800',
  'W1. Given a customer with a taxed done job, then customers.by_id answers the same sum');
create temp table tb as
  select jobs.board(pg_temp.u('b', '1')) as board;
-- Booked: the two done jobs with their tax and the open one's quote before tax.
select is(
  (select (board ->> 'revenue_cents') || ',' || (board #>> '{totals,booked_cents}') from tb),
  '15800,27800',
  'W4, K1. Given taxed jobs done today and an open one, then revenue_cents and booked_cents have the done ones'' tax, the open one its quote'
);

-- W16
select pg_temp.as_caller(pg_temp.u('a', '2'));
select ok(
  pg_temp.fails_with(format('select jobs.board(%L)', pg_temp.u('b', '1')), '42501')
    and pg_temp.fails_with(format('select customers.by_id(%L, %L)', pg_temp.u('b', '1'), pg_temp.u('c', '11')), '42501'),
  'W16. Given a tech, then who can read the board or a customer doesn''t change'
);
select pg_temp.as_caller(pg_temp.u('a', '3'));
select is(
  (select (board ->> 'revenue_cents') || ',' || (board #>> '{totals,booked_cents}')
     from jobs.board(pg_temp.u('b', '2')) board) || ','
    || (select customers.by_id(pg_temp.u('b', '2'), pg_temp.u('c', '21')) ->> 'spent_cents'),
  '7560,7560,7560',
  'W16, K2, K4. Given business B with only a done job, then booked equals revenue, and its board and customer have only its own'
);
select ok(
  pg_temp.fails_with(format('select jobs.board(%L)', pg_temp.u('b', '1')), '42501')
    and pg_temp.fails_with(format('select customers.by_id(%L, %L)', pg_temp.u('b', '1'), pg_temp.u('c', '11')), '42501'),
  'W16. Given business B''s owner, then A''s board and customer are refused'
);

select * from finish();
rollback;
