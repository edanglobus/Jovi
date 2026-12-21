-- B305 acceptance: identity.past_members(business) lists the techs who left the business on their
-- own (B116), newest left first, so the owner can erase their data on request. Erased ones stay
-- with no name or phone. Never those still on the team, turned off, erased while turned off, or
-- whose role holds business.manage. Spec: agent-os/specs/2026-12-21-0026-web-past-members-erase
-- Assumed answer: a jsonb array of {user_id, name, phone, left_at, jobs, erased_at}, as
-- identity.team_members; the caller needs team.erase in the business, else insufficient_privilege.
-- Stand ins: the spec says "Jordan" and "Dani" for several people. Here Jordan left; Sam left
-- earlier; Eve left and was erased after; Ray left, was erased, joined again and left again; Joe
-- left and joined again; Dani is turned off; Tess was turned off and erased from the drawer; Mike
-- co-owns Key Pro and left; Lin left Key Pro and works for Lock Co. Olivia owns Key Pro, Leo Lock Co.
-- One test runs in one transaction, so now() never moves: fixtures are dated before now().
-- B320 (agent-os/specs/2026-12-21-1427-web-past-member-balance): each row adds balance_cents, the
-- open balance as ledger.balances (below 0 the person owes Key Pro), null when the caller lacks
-- balance.view_all. Stand ins: Ray's entries were all settled; Kim left with no entries; Lin
-- (erased) left owing $416.50; Pat holds team.manage and team.erase but not balance.view_all.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- Ids end in 000305xxxxxx. Businesses 00000x, people 0001xx, jobs 0002xx, roles 0003xx,
-- customers and job types 0004xx, memberships 0005xx.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000305' || s)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.lock_co() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
create function pg_temp.olivia() returns uuid language sql immutable as $$ select pg_temp.id('0001a0') $$;
create function pg_temp.jordan() returns uuid language sql immutable as $$ select pg_temp.id('0001a1') $$;
create function pg_temp.sam() returns uuid language sql immutable as $$ select pg_temp.id('0001a2') $$;
create function pg_temp.eve() returns uuid language sql immutable as $$ select pg_temp.id('0001a3') $$;
create function pg_temp.ray() returns uuid language sql immutable as $$ select pg_temp.id('0001a4') $$;
create function pg_temp.joe() returns uuid language sql immutable as $$ select pg_temp.id('0001a5') $$;
create function pg_temp.dani() returns uuid language sql immutable as $$ select pg_temp.id('0001a6') $$;
create function pg_temp.tess() returns uuid language sql immutable as $$ select pg_temp.id('0001a7') $$;
create function pg_temp.mike() returns uuid language sql immutable as $$ select pg_temp.id('0001a8') $$;
create function pg_temp.lin() returns uuid language sql immutable as $$ select pg_temp.id('0001a9') $$;
create function pg_temp.leo() returns uuid language sql immutable as $$ select pg_temp.id('0001b0') $$;
create function pg_temp.kim() returns uuid language sql immutable as $$ select pg_temp.id('0001b1') $$;
create function pg_temp.pat() returns uuid language sql immutable as $$ select pg_temp.id('0001b2') $$;
create function pg_temp.job(n text) returns uuid language sql immutable as $$ select pg_temp.id('0002' || n) $$;
create function pg_temp.owner_role() returns uuid language sql immutable as $$ select pg_temp.id('0003ad') $$;
create function pg_temp.tech_role() returns uuid language sql immutable as $$ select pg_temp.id('0003ae') $$;

-- Fixtures, written as the database owner.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id('0001' || p), '+1555305' || n, now()
    from (values ('a0', '0010'), ('a1', '0011'), ('a2', '0012'), ('a3', '0013'), ('a4', '0014'),
                 ('a5', '0015'), ('a6', '0016'), ('a7', '0017'), ('a8', '0018'), ('a9', '0019'),
                 ('b0', '0030'), ('b1', '0031'), ('b2', '0032')) v (p, n);
insert into identity.users (id, phone, name) values
  (pg_temp.olivia(), '+15553050010', 'Olivia'),
  (pg_temp.jordan(), '+15553050011', 'Jordan Hayes'),
  (pg_temp.sam(), '+15553050012', 'Sam'),
  (pg_temp.eve(), '+15553050013', 'Eve'),
  (pg_temp.ray(), '+15553050014', 'Ray'),
  (pg_temp.joe(), '+15553050015', 'Joe'),
  (pg_temp.dani(), '+15553050016', 'Dani'),
  (pg_temp.tess(), '+15553050017', 'Tess'),
  (pg_temp.mike(), '+15553050018', 'Mike'),
  (pg_temp.lin(), '+15553050019', 'Lin'),
  (pg_temp.leo(), '+15553050030', 'Leo'),
  (pg_temp.kim(), '+15553050031', 'Kim'),
  (pg_temp.pat(), '+15553050032', 'Pat');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.key_pro(), 'Key Pro', 'America/New_York', 40),
  (pg_temp.lock_co(), 'Lock Co', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.owner_role(), pg_temp.key_pro(), 'owner', 'Owner'),
  (pg_temp.tech_role(), pg_temp.key_pro(), 'technician', 'Technician'),
  (pg_temp.id('0003bd'), pg_temp.lock_co(), 'owner', 'Owner'),
  (pg_temp.id('0003be'), pg_temp.lock_co(), 'technician', 'Technician'),
  (pg_temp.id('0003af'), pg_temp.key_pro(), 'office', 'Office');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select b, r, key from identity.permissions,
    (values (pg_temp.key_pro(), pg_temp.owner_role()), (pg_temp.lock_co(), pg_temp.id('0003bd'))) o (b, r)
  union all
  select b, r, k from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k,
    (values (pg_temp.key_pro(), pg_temp.tech_role()), (pg_temp.lock_co(), pg_temp.id('0003be'))) t (b, r)
  union all
  select pg_temp.key_pro(), pg_temp.id('0003af'), k from unnest(array['team.manage', 'team.erase']) k;

-- Memberships: (person, business, role, active, made days ago, ended days ago or null).
insert into identity.memberships (id, business_id, user_id, role_id, tech_percent, active, created_at, deleted_at)
  select pg_temp.id('0005' || m.n), m.business, m.person, m.role, 30, m.active,
         now() - (m.made || ' days')::interval,
         case when m.ended is null then null else now() - (m.ended || ' days')::interval end
    from (values
      ('a0', pg_temp.key_pro(), pg_temp.olivia(), pg_temp.owner_role(), true, 90, null),
      ('a1', pg_temp.key_pro(), pg_temp.jordan(), pg_temp.tech_role(), false, 90, 18),
      ('a2', pg_temp.key_pro(), pg_temp.sam(), pg_temp.tech_role(), false, 90, 33),
      ('a3', pg_temp.key_pro(), pg_temp.eve(), pg_temp.tech_role(), false, 90, 40),
      ('a4', pg_temp.key_pro(), pg_temp.ray(), pg_temp.tech_role(), false, 90, 80),
      ('c4', pg_temp.key_pro(), pg_temp.ray(), pg_temp.tech_role(), false, 60, 20),
      ('a5', pg_temp.key_pro(), pg_temp.joe(), pg_temp.tech_role(), false, 90, 50),
      ('c5', pg_temp.key_pro(), pg_temp.joe(), pg_temp.tech_role(), true, 45, null),
      ('a6', pg_temp.key_pro(), pg_temp.dani(), pg_temp.tech_role(), false, 90, null),
      ('a7', pg_temp.key_pro(), pg_temp.tess(), pg_temp.tech_role(), false, 90, null),
      ('a8', pg_temp.key_pro(), pg_temp.mike(), pg_temp.owner_role(), false, 90, 10),
      ('a9', pg_temp.key_pro(), pg_temp.lin(), pg_temp.tech_role(), false, 90, 25),
      ('b0', pg_temp.lock_co(), pg_temp.leo(), pg_temp.id('0003bd'), true, 90, null),
      ('b9', pg_temp.lock_co(), pg_temp.lin(), pg_temp.id('0003be'), true, 20, null),
      ('b8', pg_temp.lock_co(), pg_temp.jordan(), pg_temp.id('0003be'), true, 60, null),
      ('b1', pg_temp.key_pro(), pg_temp.kim(), pg_temp.tech_role(), false, 90, 12),
      ('b2', pg_temp.key_pro(), pg_temp.pat(), pg_temp.id('0003af'), true, 90, null)
    ) as m (n, business, person, role, active, made, ended);

-- Erases written straight: Eve after she left, Ray between his two memberships.
insert into identity.erased_members (business_id, user_id, erased_at) values
  (pg_temp.key_pro(), pg_temp.eve(), now() - interval '30 days'),
  (pg_temp.key_pro(), pg_temp.ray(), now() - interval '70 days');

-- Done jobs of Key Pro: Jordan holds c1, c2, c3 and c4 (c4 soft deleted); Sam holds c5.
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0004e1'), pg_temp.key_pro(), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0004f1'), pg_temp.key_pro(), '+15553053333', 'Carla', '1 Main St', 5);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       accepted_at, closed_at, closed_by, created_by, deleted_at, amount_cents,
                       payment_method, paid_to, tech_percent, tech_share_cents, business_share_cents)
  select pg_temp.job(j.n), pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'done',
         j.tech, '1 Main St, Austin', false, now() - interval '60 days', now() - interval '60 days',
         pg_temp.olivia(), pg_temp.olivia(), case when j.n = 'c4' then now() end,
         10000, 'card', 'business', 30, 3000, 7000
    from (values ('c1', pg_temp.jordan()), ('c2', pg_temp.jordan()), ('c3', pg_temp.jordan()),
                 ('c4', pg_temp.jordan()), ('c5', pg_temp.sam()), ('c6', pg_temp.ray()),
                 ('c7', pg_temp.lin())) as j (n, tech);

-- B320 ledger. Key Pro: Jordan an open -$416.50 (c1) and a settled $200.00 (c2); Sam an open
-- $63.00; Ray $10.00 and a -$30.00 correction, both settled; Lin an open -$416.50. Lock Co:
-- Jordan an open -$50.00 (on Leo's job, so Jordan's job counts stay).
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0004e2'), pg_temp.lock_co(), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0004f2'), pg_temp.lock_co(), '+15553054444', 'Dora', '2 Oak St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       accepted_at, closed_at, closed_by, created_by, amount_cents,
                       payment_method, paid_to, tech_percent, tech_share_cents, business_share_cents)
  values (pg_temp.job('d1'), pg_temp.lock_co(), pg_temp.id('0004f2'), pg_temp.id('0004e2'), 'done',
          pg_temp.leo(), '2 Oak St, Austin', false, now() - interval '30 days', now() - interval '30 days',
          pg_temp.leo(), pg_temp.leo(), 10000, 'card', 'business', 35, 3500, 6500);
insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents, created_by) values
  (pg_temp.id('0007a1'), pg_temp.key_pro(), pg_temp.jordan(), pg_temp.job('c1'), 'job', -41650, pg_temp.olivia()),
  (pg_temp.id('0007a2'), pg_temp.key_pro(), pg_temp.jordan(), pg_temp.job('c2'), 'job', 20000, pg_temp.olivia()),
  (pg_temp.id('0007a3'), pg_temp.key_pro(), pg_temp.sam(), pg_temp.job('c5'), 'job', 6300, pg_temp.olivia()),
  (pg_temp.id('0007a4'), pg_temp.key_pro(), pg_temp.ray(), pg_temp.job('c6'), 'job', 1000, pg_temp.olivia()),
  (pg_temp.id('0007a5'), pg_temp.key_pro(), pg_temp.ray(), pg_temp.job('c6'), 'correction', -3000, pg_temp.olivia()),
  (pg_temp.id('0007a6'), pg_temp.key_pro(), pg_temp.lin(), pg_temp.job('c7'), 'job', -41650, pg_temp.olivia()),
  (pg_temp.id('0007b1'), pg_temp.lock_co(), pg_temp.jordan(), pg_temp.job('d1'), 'job', -5000, pg_temp.leo());
insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count) values
  (pg_temp.id('0008a1'), pg_temp.key_pro(), pg_temp.jordan(), 20000, 1),
  (pg_temp.id('0008a2'), pg_temp.key_pro(), pg_temp.ray(), -2000, 2);
insert into ledger.settlement_entries (business_id, settlement_id, entry_id) values
  (pg_temp.key_pro(), pg_temp.id('0008a1'), pg_temp.id('0007a2')),
  (pg_temp.key_pro(), pg_temp.id('0008a2'), pg_temp.id('0007a4')),
  (pg_temp.key_pro(), pg_temp.id('0008a2'), pg_temp.id('0007a5'));
grant usage on schema extensions to jovi_api;

-- Runs one statement as the API for one caller; a failure answers {error: sqlstate} and rolls
-- back only itself.
create function pg_temp.call(person uuid, statement text) returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  begin
    execute statement into answer;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  return coalesce(answer, 'null'::jsonb);
end
$$;
create function pg_temp.past(caller uuid, business uuid) returns jsonb language sql as $$
  select pg_temp.call(caller, format('select identity.past_members(%L)', business))
$$;

-- Olivia erases Tess (turned off, B282 drawer) and Lin (left Key Pro, live in Lock Co) today.
create temp table erases as select
  pg_temp.call(pg_temp.olivia(), format('select identity.erase_member(%L, %L)', pg_temp.key_pro(), pg_temp.tess())) ->> 'outcome' as tess,
  pg_temp.call(pg_temp.olivia(), format('select identity.erase_member(%L, %L)', pg_temp.key_pro(), pg_temp.lin())) ->> 'outcome' as lin;

-- Olivia's list of Key Pro, read once after the erases.
create temp table listed as select pg_temp.past(pg_temp.olivia(), pg_temp.key_pro()) as answer;

-- Pat's list of Key Pro (team.erase, no balance.view_all), and Olivia's balances of Key Pro.
create temp table pat_listed as select pg_temp.past(pg_temp.pat(), pg_temp.key_pro()) as answer;
create temp table balances as select pg_temp.call(pg_temp.olivia(),
  format('select ledger.balances(%L)', pg_temp.key_pro())) as answer;

-- The row of one person in Olivia's list; null when not listed.
create function pg_temp.row_of(person uuid) returns jsonb language sql as $$
  select r from listed, jsonb_array_elements(
    case when jsonb_typeof(listed.answer) = 'array' then listed.answer else '[]'::jsonb end) r
   where r ->> 'user_id' = person::text
$$;
-- The list answered (an array) and the person is not in it.
create function pg_temp.not_listed(person uuid) returns boolean language sql as $$
  select jsonb_typeof(answer) = 'array' and pg_temp.row_of(person) is null from listed
$$;
-- Where the person sits in Olivia's list, from 1; null when not listed.
create function pg_temp.place(person uuid) returns bigint language sql as $$
  select p from listed, jsonb_array_elements(
    case when jsonb_typeof(listed.answer) = 'array' then listed.answer else '[]'::jsonb end)
    with ordinality as e (r, p)
   where r ->> 'user_id' = person::text
$$;
create function pg_temp.left_at(person uuid) returns timestamptz language sql as $$
  select max(deleted_at) from identity.memberships
   where business_id = pg_temp.key_pro() and user_id = person
$$;

-- Who is listed.
select results_eq(
  $$select r ->> 'name', r ->> 'phone', (r ->> 'left_at')::timestamptz = pg_temp.left_at(pg_temp.jordan()),
           (r ->> 'jobs')::int, r -> 'erased_at' = 'null'::jsonb
      from pg_temp.row_of(pg_temp.jordan()) r$$,
  $$values ('Jordan Hayes', '+15553050011', true, 3, true)$$,
  'Given Jordan left Key Pro, when the owner lists past members, then Jordan shows with name, phone, leftAt the time he left, jobs the count of Key Pro jobs he still holds and erasedAt null'
);

select ok(
  coalesce(pg_temp.place(pg_temp.jordan()) < pg_temp.place(pg_temp.sam()), false),
  'Given Jordan left on Dec 3 and Sam on Nov 18, when the owner lists past members, then Jordan comes first'
);

select results_eq(
  $$select r -> 'name' = 'null'::jsonb, r -> 'phone' = 'null'::jsonb,
           (r ->> 'erased_at')::timestamptz = now() - interval '30 days'
      from pg_temp.row_of(pg_temp.eve()) r$$,
  $$values (true, true, true)$$,
  'Given Jordan left and the owner erased him after, when the owner lists past members, then Jordan shows with name null, phone null and erasedAt the erase time'
);

select results_eq(
  $$select r ->> 'name', r ->> 'phone', r -> 'erased_at' = 'null'::jsonb
      from pg_temp.row_of(pg_temp.ray()) r$$,
  $$values ('Ray', '+15553050014', true)$$,
  'Given Jordan left, was erased, joined again and left again, when the owner lists past members, then he shows with his name and erasedAt null'
);

select ok(
  pg_temp.not_listed(pg_temp.joe()),
  'Given Jordan left and joined again, when the owner lists past members, then he is not listed'
);

select ok(
  pg_temp.not_listed(pg_temp.dani()),
  'Given Dani is turned off, when the owner lists past members, then she is not listed'
);

select ok(
  (select tess = 'erased' from erases) and pg_temp.not_listed(pg_temp.tess()),
  'Given Dani was turned off and then erased from the drawer, when the owner lists past members, then she is not listed'
);

select ok(
  pg_temp.not_listed(pg_temp.mike()),
  'Given Mike, whose role holds business.manage, left Key Pro, when the owner lists past members, then he is not listed'
);

select results_eq(
  $$select e.lin, r -> 'name' = 'null'::jsonb, r -> 'phone' = 'null'::jsonb,
           (select phone from identity.users where id = pg_temp.lin())
      from erases e, pg_temp.row_of(pg_temp.lin()) r$$,
  $$values ('erased', true, true, '+15553050019')$$,
  'Given Jordan left Key Pro and works for Lock Co, when the owner erases him in Key Pro and lists past members, then his name and phone are null in Key Pro''s list'
);

select results_eq(
  $$select (select count(*) from jobs.jobs where tech_id = pg_temp.jordan())::int, (r ->> 'jobs')::int
      from pg_temp.row_of(pg_temp.jordan()) r$$,
  $$values (4, 3)$$,
  'Given Jordan''s jobs include a deleted job, when the owner lists past members, then jobs leaves it out'
);

select is(
  pg_temp.past(pg_temp.leo(), pg_temp.lock_co()),
  '[]'::jsonb,
  'Given no one left Key Pro, when the owner lists past members, then the list is empty'
);

-- B320: balance on each past member.
select is(
  (select r -> 'balance_cents' from pg_temp.row_of(pg_temp.jordan()) r),
  '-41650'::jsonb,
  'Given Jordan left Key Pro owing $416.50 in entries not settled, when the owner lists past members, then Jordan''s balanceCents is -41650'
);

select is(
  (select r -> 'balance_cents' from pg_temp.row_of(pg_temp.sam()) r),
  '6300'::jsonb,
  'Given Key Pro owes Sam $63.00 in entries not settled, when the owner lists past members, then Sam''s balanceCents is 6300'
);

select is(
  (select r -> 'balance_cents' from pg_temp.row_of(pg_temp.ray()) r),
  '0'::jsonb,
  'Given Jordan''s entries were all closed in a settlement, when the owner lists past members, then his balanceCents is 0'
);

select is(
  (select r -> 'balance_cents' from pg_temp.row_of(pg_temp.kim()) r),
  '0'::jsonb,
  'Given Jordan left with no ledger entries, when the owner lists past members, then his balanceCents is 0'
);

select is(
  (select r -> 'balance_cents' from pg_temp.row_of(pg_temp.jordan()) r),
  '-41650'::jsonb,
  'Given Jordan has a settled $200.00 entry and an open -$416.50 entry, when the owner lists past members, then his balanceCents is -41650'
);

select is(
  (select r -> 'balance_cents' from pg_temp.row_of(pg_temp.jordan()) r),
  (select to_jsonb(sum(cents)) from ledger.entries e
    where e.business_id = pg_temp.key_pro() and e.tech_id = pg_temp.jordan()
      and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id)),
  'Given Jordan works for Lock Co too and owes Lock Co $50.00, when the Key Pro owner lists past members, then his balanceCents counts only Key Pro''s entries'
);

select results_eq(
  $$select r -> 'erased_at' <> 'null'::jsonb, r -> 'balance_cents'
      from pg_temp.row_of(pg_temp.lin()) r$$,
  $$values (true, '-41650'::jsonb)$$,
  'Given Jordan left owing $416.50 and the owner erased him, when the owner lists past members, then his row has erasedAt set and balanceCents -41650'
);

select is(
  (select r -> 'balance_cents' from pg_temp.row_of(pg_temp.jordan()) r),
  (select b -> 'balance_cents' from balances, jsonb_array_elements(balances.answer) b
    where b ->> 'tech_id' = pg_temp.jordan()::text),
  'Given Jordan''s balanceCents, when the owner lists past members, then it equals his balance_cents from `listBalances` for Key Pro'
);

-- Permissions.
select ok(
  coalesce((select jsonb_array_length(answer) > 0
                   and bool_and(r -> 'balance_cents' = 'null'::jsonb)
              from pat_listed, jsonb_array_elements(
                case when jsonb_typeof(answer) = 'array' then answer else '[]'::jsonb end) r
             group by answer), false),
  'Given a caller whose actions for Key Pro hold team.erase but not balance.view_all, when they list past members, then every balanceCents is null'
);

select ok(
  case when to_regprocedure('ledger.tech_balances(uuid)') is null then false
       else not has_function_privilege('jovi_api', 'ledger.tech_balances(uuid)', 'execute')
        and not has_function_privilege('authenticated', 'ledger.tech_balances(uuid)', 'execute')
        and not has_function_privilege('anon', 'ledger.tech_balances(uuid)', 'execute') end,
  'Given `ledger.tech_balances`, when jovi_api, authenticated or anon runs it, then it is refused (granted to no one)'
);

select is(
  pg_temp.past(pg_temp.leo(), pg_temp.key_pro()),
  '{"error": "42501"}'::jsonb,
  'Given the caller holds team.erase in Lock Co only, when the definer runs for Key Pro, then it raises insufficient_privilege and lists no one of Key Pro'
);

select * from finish();
rollback;
