-- B898 acceptance: what an offer says about the money, and undo of an accept.
-- Spec: agent-os/specs/2026-12-28-1400-servlex-look
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

create function pg_temp.u(short text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-000000898' || lpad(short, 3, '0'))::uuid $$;

set local session_replication_role = replica;
-- Olive owns Key Pro, Ann (70), Ben (none set) and Cal are its techs. Bob owns Bob Locks.
insert into identity.users (id, name)
  select pg_temp.u(v.id), v.name
    from (values ('0a0', 'Olive'), ('0a1', 'Ann'), ('0a2', 'Ben'), ('0a3', 'Cal'), ('0b0', 'Bob')) v(id, name);
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.u('00a'), 'Key Pro', 'America/New_York', 40), (pg_temp.u('00b'), 'Bob Locks', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('1a0'), pg_temp.u('00a'), 'owner', 'Owner'),
  (pg_temp.u('1a1'), pg_temp.u('00a'), 'technician', 'Technician'),
  (pg_temp.u('1b0'), pg_temp.u('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key from identity.roles r cross join identity.permissions p where r.key = 'owner'
  union all
  select pg_temp.u('00a'), pg_temp.u('1a1'), unnest(array['job.accept', 'job.update_status']);
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  (pg_temp.u('00a'), pg_temp.u('0a0'), pg_temp.u('1a0'), null),
  (pg_temp.u('00a'), pg_temp.u('0a1'), pg_temp.u('1a1'), 70),
  (pg_temp.u('00a'), pg_temp.u('0a2'), pg_temp.u('1a1'), null),
  (pg_temp.u('00a'), pg_temp.u('0a3'), pg_temp.u('1a1'), null),
  (pg_temp.u('00b'), pg_temp.u('0b0'), pg_temp.u('1b0'), null);
-- 2a1 is an older version of 2a0. Safe has 4 done jobs: too few.
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, deleted_at, replaced_by) values
  (pg_temp.u('2a1'), pg_temp.u('00a'), 'rekey', 'Old rekey', 'key', 60, now(), pg_temp.u('2a0')),
  (pg_temp.u('2a0'), pg_temp.u('00a'), 'rekey', 'Rekey', 'key', 60, null, null),
  (pg_temp.u('2a2'), pg_temp.u('00a'), 'safe', 'Safe', 'key', 60, null, null);
insert into customers.customers (id, business_id, phone, name, job_count) values
  (pg_temp.u('3a0'), pg_temp.u('00a'), '+15551110898', 'Kevin Brooks', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, number, duration_minutes,
                       scheduled_at, quoted_price_cents, notes)
  select pg_temp.u(v.id), pg_temp.u('00a'), pg_temp.u('3a0'), pg_temp.u(v.type), '1 Main St', pg_temp.u('0a0'), v.n, 60,
         now() + interval '1 day', v.price, 'Gate 42'
    from (values ('0c1', 1001, '2a0', 15000), ('0c2', 1002, '2a0', null), ('0c3', 1003, '2a2', null), ('0c4', 1004, '2a0', 9000),
                 ('0c5', 1005, '2a0', 9000), ('0c6', 1006, '2a0', 9000)) v(id, n, type, price);
-- Rekeys done for 100, 120, 140, 160 and 900 dollars; one more than a year ago.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, number, duration_minutes, status,
                       closed_at, tech_id, amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents)
  select gen_random_uuid(), pg_temp.u('00a'), pg_temp.u('3a0'), pg_temp.u(v.type), '1 Main St', pg_temp.u('0a0'),
         1100 + row_number() over (), 60, 'done', now() - v.ago, pg_temp.u('0a2'), v.amount, 'cash', 'business', 40, 0, v.amount
    from (values ('2a0', 10000, interval '1 day'), ('2a0', 12000, '2 days'), ('2a1', 14000, '3 days'),
                 ('2a1', 16000, '4 days'), ('2a0', 90000, '5 days'), ('2a0', 100, '400 days'),
                 ('2a2', 10000, '1 day'), ('2a2', 10000, '2 days'), ('2a2', 10000, '3 days'), ('2a2', 10000, '4 days')
         ) v(type, amount, ago);
set local session_replication_role = origin;
grant usage on schema extensions to jovi_api;

create function pg_temp.sign_in(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u(person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.view_of(person text, job text) returns jsonb language plpgsql as $$
begin
  perform pg_temp.sign_in(person);
  return dispatch.offer_view(pg_temp.u('00a'), pg_temp.u(job)) -> 'offer';
end
$$;
create function pg_temp.undo(person text, business text, job text) returns text language plpgsql as $$
begin
  perform pg_temp.sign_in(person);
  return dispatch.undo_accept(pg_temp.u(business), pg_temp.u(job)) ->> 'outcome';
exception when insufficient_privilege then
  return 'refused';
end
$$;
-- "Ann open, Ben taken": the offers of a job.
create function pg_temp.offers(job text) returns text language sql security definer as $$
  select string_agg(u.name || ' ' || coalesce(o.answer, 'open'), ', ' order by u.name)
    from dispatch.job_offers o join identity.users u on u.id = o.tech_id where o.job_id = pg_temp.u(offers.job)
$$;
create function pg_temp.job(job text) returns text language sql security definer as $$
  select j.status || ' ' || coalesce(u.name, '-') from jobs.jobs j left join identity.users u on u.id = j.tech_id
   where j.id = pg_temp.u(job.job)
$$;
create function pg_temp.notices(kind text) returns integer language sql security definer as $$
  select count(*)::integer from messaging.notifications n where n.category = notices.kind and n.user_id = pg_temp.u('0a0')
$$;

select pg_temp.sign_in('0a0');
select dispatch.send_offers(pg_temp.u('00a'), pg_temp.u(j), array[pg_temp.u('0a1'), pg_temp.u('0a2'), pg_temp.u('0a3')], null)
  from unnest(array['0c1', '0c2', '0c3', '0c4', '0c5', '0c6']) j;

select is(pg_temp.view_of('0a1', '0c1') -> 'money', '{"price_cents": 15000, "parts_cents": 0, "tax_basis_points": null,
  "job_percent": null, "job_type_percent": null, "usual": null, "tech_percent": 70, "business_percent": 40,
  "tech_shares_tax": false, "tech_owns": false}'::jsonb,
  'Given an offer with a price, then the price and this tech''s own percent');
select is(pg_temp.view_of('0a2', '0c1') #> '{money,tech_percent}', 'null'::jsonb,
  'Given another tech with no percent of their own, then theirs, not the first one''s');
select ok(pg_temp.view_of('0a1', '0c1')::text !~* 'Main|Gate|Kevin|5551110898',
  'Given an offer before accept, then it has no street, notes or customer');
select is(pg_temp.view_of('0a1', '0c2') #> '{money,usual}', '{"from_cents": 12000, "to_cents": 16000}'::jsonb,
  'Given a job with no price, then the middle half of the last year''s jobs of its type, older versions of the type too');
select is(pg_temp.view_of('0a1', '0c3') #> '{money,usual}', 'null'::jsonb,
  'Given a job with no price and fewer than 5 past jobs of its type, then no range');

-- Undo.
select pg_temp.sign_in('0a3');
select dispatch.decline_offer(pg_temp.u('00a'), pg_temp.u('0c1'));
select pg_temp.sign_in('0a1');
select dispatch.accept_offer(pg_temp.u('00a'), pg_temp.u('0c1'));
select is(pg_temp.view_of('0a1', '0c1') -> 'money', 'null'::jsonb, 'Given an offer that was answered, then no money on it');
select is(pg_temp.undo('0a2', '00a', '0c1'), 'not_found',
  'Given a tech who had the offer but did not take the job, when they send undo, then not_found');
select is(pg_temp.undo('0b0', '00a', '0c1'), 'refused', 'Given someone of another business, then refused');
select is(pg_temp.job('0c1') || ' / ' || pg_temp.offers('0c1'), 'accepted Ann / Ann accepted, Ben taken, Cal declined',
  'and nothing changed');
select is(pg_temp.undo('0a1', '00a', '0c1'), 'undone', 'Given Take it a moment ago, when undo is sent, then undone');
select is(pg_temp.job('0c1') || ' / ' || pg_temp.offers('0c1'), 'offered - / Ann open, Ben open, Cal declined',
  'and the offer is open for this tech and the others who had it, not for the one who said no');
select is(pg_temp.undo('0a1', '00a', '0c1') || ' ' || pg_temp.job('0c1'), 'undone offered -', 'Given a repeat, then the same answer');
select is(pg_temp.notices('job_taken') || ' ' || pg_temp.notices('job_handed_back'), '1 1',
  'and the office, told it was taken, is told it is not');
select pg_temp.sign_in('0a2');
select is(dispatch.accept_offer(pg_temp.u('00a'), pg_temp.u('0c1')) ->> 'outcome', 'accepted',
  'Given an undone accept, then the other tech can take it');

-- Assigned by the office, not taken.
select pg_temp.sign_in('0a0');
select dispatch.assign_job(pg_temp.u('00a'), pg_temp.u('0c6'), pg_temp.u('0a1'), true);
select is(pg_temp.undo('0a1', '00a', '0c6') || ' ' || pg_temp.job('0c6') || ' / ' || pg_temp.offers('0c6'),
  'not_found accepted Ann / Ann accepted, Ben taken, Cal taken',
  'Given the office gave the job to a tech who had an offer, when that tech sends undo, then not_found and nothing changes');

-- Too late.
select pg_temp.sign_in('0a1');
select dispatch.accept_offer(pg_temp.u('00a'), pg_temp.u('0c4'));
select dispatch.accept_offer(pg_temp.u('00a'), pg_temp.u('0c5'));
select jobs.move_status(pg_temp.u('00a'), pg_temp.u('0c4'), 'on_the_way', null, null, null);
select is(pg_temp.undo('0a1', '00a', '0c4') || ' ' || pg_temp.job('0c4'), 'too_late on_the_way Ann',
  'Given the tech is already on the way, when undo is sent, then too_late and nothing changes');
reset role;
update dispatch.job_offers set answered_at = answered_at - interval '31 seconds' where job_id = pg_temp.u('0c5');
select is(pg_temp.undo('0a1', '00a', '0c5') || ' ' || pg_temp.job('0c5'), 'too_late accepted Ann',
  'Given 30 seconds passed, when undo is sent, then too_late and nothing changes');

-- Ben left before Ann's undo.
reset role;
update dispatch.job_offers set answered_at = now() where job_id = pg_temp.u('0c5');
update identity.memberships set active = false where user_id = pg_temp.u('0a2');
select is(pg_temp.undo('0a1', '00a', '0c5') || ' / ' || pg_temp.offers('0c5'), 'undone / Ann open, Ben taken, Cal open',
  'Given a tech who can no longer take jobs, when the accept is undone, then their offer stays closed');

reset role;
select * from finish();
rollback;
