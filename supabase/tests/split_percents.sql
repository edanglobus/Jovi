-- B110 acceptance: a tech's percent and the business default. Spec: agent-os/specs/2026-12-15-0529-tech-percent
-- The API calls identity.set_member_percent and identity.set_business_split as the role jovi_api,
-- with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- Fixtures, written as the database owner. Olive owns Key Pro (default 35%). Ann (35%), Dan (no
-- own percent), Eve (disabled) and Rex (removed) are its techs; Ann is a tech of Bob Locks too
-- (30%). Bob owns Bob Locks (default 35%). Cal is in no business. Gil owns Gone Co, removed.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000110a0', '+15550011010', now()),
  ('00000000-0000-0000-0000-0000000110a1', '+15550011011', now()),
  ('00000000-0000-0000-0000-0000000110a2', '+15550011012', now()),
  ('00000000-0000-0000-0000-0000000110a3', '+15550011013', now()),
  ('00000000-0000-0000-0000-0000000110a4', '+15550011014', now()),
  ('00000000-0000-0000-0000-0000000110b0', '+15550011020', now()),
  ('00000000-0000-0000-0000-0000000110c0', '+15550011030', now()),
  ('00000000-0000-0000-0000-0000000110d0', '+15550011040', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000110a0', '+15550011010', 'Olive'),
  ('00000000-0000-0000-0000-0000000110a1', '+15550011011', 'Ann'),
  ('00000000-0000-0000-0000-0000000110a2', '+15550011012', 'Dan'),
  ('00000000-0000-0000-0000-0000000110a3', '+15550011013', 'Eve'),
  ('00000000-0000-0000-0000-0000000110a4', '+15550011014', 'Rex'),
  ('00000000-0000-0000-0000-0000000110b0', '+15550011020', 'Bob'),
  ('00000000-0000-0000-0000-0000000110c0', '+15550011030', 'Cal'),
  ('00000000-0000-0000-0000-0000000110d0', '+15550011040', 'Gil');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000001100a', 'Key Pro', 'America/New_York', 35),
  ('00000000-0000-0000-0000-00000001100b', 'Bob Locks', 'America/Chicago', 35),
  ('00000000-0000-0000-0000-00000001100c', 'Gone Co', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000110ad', '00000000-0000-0000-0000-00000001100a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000110ae', '00000000-0000-0000-0000-00000001100a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000110bd', '00000000-0000-0000-0000-00000001100b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000110be', '00000000-0000-0000-0000-00000001100b', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000110cd', '00000000-0000-0000-0000-00000001100c', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select o.b, o.r, p.key
    from identity.permissions p,
         (values ('00000000-0000-0000-0000-00000001100a'::uuid, '00000000-0000-0000-0000-0000000110ad'::uuid),
                 ('00000000-0000-0000-0000-00000001100b', '00000000-0000-0000-0000-0000000110bd'),
                 ('00000000-0000-0000-0000-00000001100c', '00000000-0000-0000-0000-0000000110cd')) o(b, r)
  union all
  select '00000000-0000-0000-0000-00000001100a', '00000000-0000-0000-0000-0000000110ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active, deleted_at) values
  ('00000000-0000-0000-0000-00000001100a', '00000000-0000-0000-0000-0000000110a0', '00000000-0000-0000-0000-0000000110ad', null, true, null),
  ('00000000-0000-0000-0000-00000001100a', '00000000-0000-0000-0000-0000000110a1', '00000000-0000-0000-0000-0000000110ae', 35, true, null),
  ('00000000-0000-0000-0000-00000001100a', '00000000-0000-0000-0000-0000000110a2', '00000000-0000-0000-0000-0000000110ae', null, true, null),
  ('00000000-0000-0000-0000-00000001100a', '00000000-0000-0000-0000-0000000110a3', '00000000-0000-0000-0000-0000000110ae', 30, false, null),
  ('00000000-0000-0000-0000-00000001100a', '00000000-0000-0000-0000-0000000110a4', '00000000-0000-0000-0000-0000000110ae', 30, true, now()),
  ('00000000-0000-0000-0000-00000001100b', '00000000-0000-0000-0000-0000000110b0', '00000000-0000-0000-0000-0000000110bd', null, true, null),
  ('00000000-0000-0000-0000-00000001100b', '00000000-0000-0000-0000-0000000110a1', '00000000-0000-0000-0000-0000000110be', 30, true, null),
  ('00000000-0000-0000-0000-00000001100c', '00000000-0000-0000-0000-0000000110d0', '00000000-0000-0000-0000-0000000110cd', null, true, null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000110e1', '00000000-0000-0000-0000-00000001100a', 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000110f1', '00000000-0000-0000-0000-00000001100a', '+15551112222', 'Carla', '1 Main St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000110' || n)::uuid, '00000000-0000-0000-0000-00000001100a',
         '00000000-0000-0000-0000-0000000110f1', '00000000-0000-0000-0000-0000000110e1', '1 Main St',
         '00000000-0000-0000-0000-0000000110a0'
    from unnest(array['c1', 'c2', 'c3', 'd1', 'd2']) n;
-- Gone Co is removed after its fixtures.
update identity.businesses set deleted_at = now() where id = '00000000-0000-0000-0000-00000001100c';
-- c1, c2 and c3 are Ann's jobs, d1 and d2 are Dan's; all arrived.
update jobs.jobs set tech_id = '00000000-0000-0000-0000-0000000110a1'
 where id in ('00000000-0000-0000-0000-0000000110c1', '00000000-0000-0000-0000-0000000110c2',
              '00000000-0000-0000-0000-0000000110c3');
update jobs.jobs set tech_id = '00000000-0000-0000-0000-0000000110a2'
 where id in ('00000000-0000-0000-0000-0000000110d1', '00000000-0000-0000-0000-0000000110d2');
update jobs.jobs set status = 'accepted' where business_id = '00000000-0000-0000-0000-00000001100a';
update jobs.jobs set status = 'on_the_way' where business_id = '00000000-0000-0000-0000-00000001100a';
update jobs.jobs set status = 'arrived' where business_id = '00000000-0000-0000-0000-00000001100a';

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

create function pg_temp.as_user(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end
$$;

create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end
$$;

-- Short ids: u('a1') is Ann, b('a') is Key Pro.
create function pg_temp.u(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000110' || n)::uuid
$$;
create function pg_temp.b(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-00000001100' || n)::uuid
$$;

-- Runs a statement as the current caller. A missing function or a refusal comes back as
-- {"error": sqlstate}, so a missing function fails its own test and not the whole file.
create function pg_temp.call(statement text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute statement into answer;
  return answer;
exception when others then
  return jsonb_build_object('error', sqlstate);
end
$$;

-- A percent of null with follow = true puts the tech back on the business default.
create function pg_temp.set_percent(business uuid, member uuid, percent int, follow boolean default false)
returns jsonb language sql as $$
  select pg_temp.call(format('select identity.set_member_percent(%L, %L, %s::smallint, %L)',
                             business, member, coalesce(percent::text, 'null'), follow))
$$;
create function pg_temp.set_split(business uuid, percent int) returns jsonb language sql as $$
  select pg_temp.call(format('select identity.set_business_split(%L, %s::smallint)', business, percent))
$$;

-- Reads as the database owner.
create function pg_temp.percent_of(business uuid, member uuid) returns text language sql security definer as $$
  select coalesce(tech_percent::text, 'null') from identity.memberships
   where business_id = business and user_id = member
$$;
create function pg_temp.default_of(business uuid) returns int language sql security definer as $$
  select default_tech_percent::int from identity.businesses where id = business
$$;
create function pg_temp.audit_rows(tbl text) returns int language sql security definer as $$
  select count(*)::int from audit.log where action = tbl || '.update' and business_id = pg_temp.b('a')
$$;

-- Money of a $200 card job paid to the business, split at a percent.
create function pg_temp.money(percent int) returns jsonb language sql as $$
  select jsonb_build_object('amount_cents', 20000, 'parts', '[]'::jsonb, 'payment_method', 'card',
    'paid_to', 'business', 'tech_percent', percent,
    'tech_share_cents', 20000 * percent / 100, 'business_share_cents', 20000 - 20000 * percent / 100,
    'balance_change_cents', 20000 * percent / 100)
$$;
-- Closes a job the way the API does: close_view gives both percents, pickSplitPercent takes the
-- tech's own, else the business default, and close_job saves that split and its ledger line.
-- Picks the percent like pickSplitPercent (apps/api/src/modules/ledger/domain/split.ts): own, else the default.
create function pg_temp.close(n text) returns jsonb language plpgsql as $$
declare
  percents jsonb := jobs.close_view(pg_temp.b('a'), pg_temp.u(n), 'done');
begin
  return jobs.close_job(pg_temp.b('a'), pg_temp.u(n), 'done',
    pg_temp.money(coalesce((percents ->> 'tech_percent')::int, (percents ->> 'business_percent')::int)), null);
end
$$;
-- A closed job's saved percent, shares and ledger line, read as the database owner.
create function pg_temp.closed(n text) returns text language sql security definer as $$
  select format('%s%% tech %s business %s ledger %s', j.tech_percent, j.tech_share_cents,
                j.business_share_cents, ledger.job_move_cents(j.id))
    from jobs.jobs j where j.id = pg_temp.u(n)
$$;


create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

-- Counts of what a percent change must not touch.
create function pg_temp.money_state() returns jsonb language sql security definer as $$
  select jsonb_build_object(
    'entries', (select count(*) from ledger.entries where business_id = pg_temp.b('a')),
    'cents', (select coalesce(sum(cents), 0) from ledger.entries where business_id = pg_temp.b('a')),
    'jobs', (select jsonb_agg(to_jsonb(j) - 'updated_at' order by j.id) from jobs.jobs j
              where j.business_id = pg_temp.b('a')))
$$;

-- Tech percent --------------------------------------------------------------------------------

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table first_answer as select pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a1'), 40) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', (answer -> 'member' ->> 'tech_percent')::int,
           (answer -> 'member' ->> 'percent_in_use')::int, pg_temp.percent_of(pg_temp.b('a'), pg_temp.u('a1'))
      from first_answer$$,
  $$values ('changed', 40, 40, '40')$$,
  'Given a tech at 35%, when the owner sets their percent to 40, then the answer shows techPercent 40 and percentInUse 40'
);

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table again_answer as select pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a1'), 40) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select a.answer = f.answer, pg_temp.audit_rows('identity.memberships'),
           (select l.before ->> 'tech_percent' from audit.log l where l.action = 'identity.memberships.update'
              and l.business_id = pg_temp.b('a')),
           (select l.after ->> 'tech_percent' from audit.log l where l.action = 'identity.memberships.update'
              and l.business_id = pg_temp.b('a'))
      from first_answer f, again_answer a$$,
  $$values (true, 1, '35', '40')$$,
  'Given a tech at 40%, when the owner sends 40 again, then they get 200 with the same member and no new audit row'
);

select results_eq(
  $$select count(*)::int, min(actor_user_id::text), bool_and('tech_percent' = any(changed_columns)),
           min(before ->> 'tech_percent'), min(after ->> 'tech_percent')
      from audit.log
     where business_id = pg_temp.b('a') and action = 'identity.memberships.update'$$,
  $$values (1, '00000000-0000-0000-0000-0000000110a0', true, '35', '40')$$,
  'Given the owner changed a tech''s percent from 35 to 40, when the audit log is read, then it has one update row on identity.memberships by the owner naming tech_percent, with old 35 and new 40 not masked'
);

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table null_answer as select pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a1'), null, true) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', answer -> 'member' -> 'tech_percent', (answer -> 'member' ->> 'percent_in_use')::int,
           pg_temp.percent_of(pg_temp.b('a'), pg_temp.u('a1'))
      from null_answer$$,
  $$values ('changed', 'null'::jsonb, 35, 'null')$$,
  'Given a tech at 40%, when the owner sets their percent to null, then the answer shows techPercent null and percentInUse the business default'
);

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table edge_answers as select
  pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a1'), 0) as zero,
  pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a2'), 100) as hundred;
select pg_temp.as_owner();
select results_eq(
  $$select zero ->> 'outcome', hundred ->> 'outcome', pg_temp.percent_of(pg_temp.b('a'), pg_temp.u('a1')),
           pg_temp.percent_of(pg_temp.b('a'), pg_temp.u('a2'))
      from edge_answers$$,
  $$values ('changed', 'changed', '0', '100')$$,
  'Given a tech, when the owner sets their percent to 0 or to 100, then it is saved'
);

-- Business default ----------------------------------------------------------------------------

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table split_answer as select pg_temp.set_split(pg_temp.b('a'), 30) as answer;
create temp table split_again as select pg_temp.set_split(pg_temp.b('a'), 30) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', (answer -> 'split' ->> 'default_tech_percent')::int, pg_temp.default_of(pg_temp.b('a'))
      from split_answer$$,
  $$values ('changed', 30, 30)$$,
  'Given a business at 35%, when the owner sets the default to 30, then the answer shows defaultTechPercent 30'
);

select results_eq(
  $$select a.answer = s.answer, pg_temp.audit_rows('identity.businesses')
      from split_answer s, split_again a$$,
  $$values (true, 1)$$,
  'Given a business at 30%, when the owner sends 30 again, then they get 200 with the same split and no new audit row'
);

select results_eq(
  $$select count(*)::int, min(actor_user_id::text), bool_and('default_tech_percent' = any(changed_columns)),
           min(before ->> 'default_tech_percent'), min(after ->> 'default_tech_percent')
      from audit.log
     where business_id = pg_temp.b('a') and action = 'identity.businesses.update'$$,
  $$values (1, '00000000-0000-0000-0000-0000000110a0', true, '35', '30')$$,
  'Given the owner changed the default from 35 to 30, when the audit log is read, then it has one update row on identity.businesses by the owner naming default_tech_percent, with old 35 and new 30 not masked'
);

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table invite_answer as select pg_temp.call(format(
  'select identity.create_invite(%L, null, %L, null, %L, null::smallint, sha256(%L::bytea))',
  pg_temp.b('a'), '+15550011099', 'Tia', 'tia-link')) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select (answer -> 'invite' ->> 'tech_percent')::int, (select tech_percent::int from identity.invites
      where token_hash = sha256('tia-link'::bytea))
      from invite_answer$$,
  $$values (30, 30)$$,
  'Given a business default changed to 30, when the owner invites a tech without a percent, then the invite has 30'
);

-- Counts for jobs closed after the change only -------------------------------------------------

-- Ann is back at 35, Dan follows the default and the default is back at 35. Ann closes c1 and
-- Dan closes d1, both at 35.
select pg_temp.as_caller(pg_temp.u('a0'));
select pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a1'), 35);
select pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a2'), null, true);
select pg_temp.set_split(pg_temp.b('a'), 35);
select pg_temp.as_caller(pg_temp.u('a1'));
select pg_temp.close('c1');
select pg_temp.as_caller(pg_temp.u('a2'));
select pg_temp.close('d1');
select pg_temp.as_caller(pg_temp.u('a0'));
create temp table before_change as select pg_temp.money_state() as state, ledger.balances(pg_temp.b('a')) as balances;
select pg_temp.as_owner();

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table change_answer as select pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a1'), 40) as answer;
create temp table after_change as select pg_temp.money_state() as state, ledger.balances(pg_temp.b('a')) as balances;
select pg_temp.as_owner();
select results_eq(
  $$select c.answer ->> 'outcome', b.state = a.state, b.balances = a.balances, pg_temp.closed('c1')
      from change_answer c, before_change b, after_change a$$,
  $$values ('changed', true, true, '35% tech 7000 business 13000 ledger 7000')$$,
  'Given a job closed at 35%, when the owner changes the tech''s percent to 40, then the job keeps tech_percent 35, its shares and its ledger line, and the tech''s balance is unchanged'
);

select results_eq(
  $$select c.answer ->> 'outcome', b.state = a.state
      from change_answer c, before_change b, after_change a$$,
  $$values ('changed', true)$$,
  'Given a percent change, when it is saved, then no ledger line and no job row is written'
);

select pg_temp.as_caller(pg_temp.u('a1'));
create temp table close_two as select pg_temp.close('c2') as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', pg_temp.closed('c2'), pg_temp.closed('c1') from close_two$$,
  $$values ('closed', '40% tech 8000 business 12000 ledger 8000', '35% tech 7000 business 13000 ledger 7000')$$,
  'Given the tech''s percent changed to 40, when the tech closes their next job, then the split uses 40'
);

-- Dan has no own percent; he closed d1 at the default 35 above.
select pg_temp.as_caller(pg_temp.u('a0'));
select pg_temp.set_split(pg_temp.b('a'), 30);
select pg_temp.as_caller(pg_temp.u('a2'));
create temp table dan_close as select pg_temp.close('d2') as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', pg_temp.percent_of(pg_temp.b('a'), pg_temp.u('a2')), pg_temp.closed('d2'),
           pg_temp.closed('d1')
      from dan_close$$,
  $$values ('closed', 'null', '30% tech 6000 business 14000 ledger 6000', '35% tech 7000 business 13000 ledger 7000')$$,
  'Given a tech whose percent is null, when the default changes from 35 to 30 and the tech closes a job, then the split uses 30, and a job they closed before keeps 35'
);

select pg_temp.as_caller(pg_temp.u('a1'));
create temp table close_three as select pg_temp.close('c3') as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', pg_temp.default_of(pg_temp.b('a')), pg_temp.closed('c3') from close_three$$,
  $$values ('closed', 30, '40% tech 8000 business 12000 ledger 8000')$$,
  'Given a business default changed to 30 and a tech with an own percent of 40, when that tech''s job is closed, then 40 is used'
);

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table correct_view_one as select jobs.correct_view(pg_temp.b('a'), pg_temp.u('c1')) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', (answer ->> 'tech_percent')::int,
           pg_temp.percent_of(pg_temp.b('a'), pg_temp.u('a1')) from correct_view_one$$,
  $$values ('ready', 35, '40')$$,
  'Given a job closed at 35% and the tech''s percent changed to 40, when the owner corrects that job''s amount, then the correction splits with 35'
);

-- Errors ---------------------------------------------------------------------------------------

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table bad_before as select pg_temp.percent_of(pg_temp.b('a'), pg_temp.u('a1')) as tech,
  pg_temp.default_of(pg_temp.b('a')) as business;
create temp table bad_answers as select
  pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a1'), 101) ->> 'outcome' as member_high,
  pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a1'), -1) ->> 'outcome' as member_low,
  pg_temp.set_split(pg_temp.b('a'), 101) ->> 'outcome' as split_high,
  pg_temp.set_split(pg_temp.b('a'), -1) ->> 'outcome' as split_low;
select pg_temp.as_owner();
select results_eq(
  $$select a.member_high, a.member_low, a.split_high, a.split_low,
           pg_temp.percent_of(pg_temp.b('a'), pg_temp.u('a1')) = b.tech, pg_temp.default_of(pg_temp.b('a')) = b.business
      from bad_answers a, bad_before b$$,
  $$values ('invalid_percent', 'invalid_percent', 'invalid_percent', 'invalid_percent', true, true)$$,
  'Given either database function, when it gets a percent outside 0-100, then it answers `invalid_percent` and nothing changes'
);

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table missing_answers as select
  pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('c0'), 40) ->> 'outcome' as stranger,
  pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a4'), 40) ->> 'outcome' as removed,
  pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a3'), 40) ->> 'outcome' as disabled;
select pg_temp.as_caller(pg_temp.u('d0'));
create temp table gone_answer as select pg_temp.set_split(pg_temp.b('c'), 30) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select stranger, removed, disabled, pg_temp.percent_of(pg_temp.b('a'), pg_temp.u('a3')),
           pg_temp.percent_of(pg_temp.b('a'), pg_temp.u('a4'))
      from missing_answers$$,
  $$values ('not_found', 'not_found', 'not_found', '30', '30')$$,
  'Given a userId who is not in the business, a removed membership or a disabled tech, when the owner sets their percent, then 404 `not_found`'
);

-- The API answers 404 at its door: a token never lists a removed business. A direct call (or an
-- hour-old token) meets can() first, which refuses a removed business.
select results_eq(
  $$select answer ->> 'error', pg_temp.default_of(pg_temp.b('c')) from gone_answer$$,
  $$values ('42501', 35)$$,
  'Given a removed (soft deleted) business, when its owner calls set_business_split directly, then it refuses with 42501 and the default stays 35'
);

-- Permissions ----------------------------------------------------------------------------------

select pg_temp.as_caller(pg_temp.u('a1'));
create temp table tech_answers as select
  pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a1'), 90) ->> 'error' as own,
  pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a2'), 90) ->> 'error' as other,
  pg_temp.set_split(pg_temp.b('a'), 90) ->> 'error' as split;
select pg_temp.as_owner();
select results_eq(
  $$select own, other, split, pg_temp.percent_of(pg_temp.b('a'), pg_temp.u('a1')),
           pg_temp.percent_of(pg_temp.b('a'), pg_temp.u('a2')), pg_temp.default_of(pg_temp.b('a'))
      from tech_answers$$,
  $$values ('42501', '42501', '42501', '40', 'null', 30)$$,
  'Given either database function, when a caller without the key (`team.manage` or `business.manage`) in that business calls it directly, then it refuses and nothing changes'
);

select pg_temp.as_caller(pg_temp.u('b0'));
create temp table other_owner_answers as select
  pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a1'), 90) ->> 'error' as member,
  pg_temp.set_split(pg_temp.b('a'), 90) ->> 'error' as split;
select pg_temp.as_owner();
select results_eq(
  $$select member, split, pg_temp.percent_of(pg_temp.b('a'), pg_temp.u('a1')), pg_temp.default_of(pg_temp.b('a'))
      from other_owner_answers$$,
  $$values ('42501', '42501', '40', 30)$$,
  'Given the owner of business A, when they set a percent of a tech in business B or B''s default, then they get 404 `not_found` and B is unchanged (the database refuses the same way)'
);

select pg_temp.as_caller(pg_temp.u('b0'));
select pg_temp.set_percent(pg_temp.b('b'), pg_temp.u('a1'), 55);
select pg_temp.as_owner();
select results_eq(
  $$select pg_temp.percent_of(pg_temp.b('a'), pg_temp.u('a1')), pg_temp.percent_of(pg_temp.b('b'), pg_temp.u('a1'))$$,
  $$values ('40', '55')$$,
  'Given a tech who serves businesses A and B, when the owner of A sets their percent, then only their A membership changes'
);

select pg_temp.as_caller(pg_temp.u('c0'));
select is(
  (select array[pg_temp.set_percent(pg_temp.b('a'), pg_temp.u('a1'), 90) ->> 'error',
                pg_temp.set_split(pg_temp.b('a'), 90) ->> 'error']),
  array['42501', '42501'],
  'Given a signed-in person with no business, when they call either route, then they get 403 `no_business` (the database refuses)'
);
select pg_temp.as_owner();

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, to_regprocedure('identity.set_member_percent(uuid,uuid,smallint,boolean)')::oid, 'EXECUTE')),
  array['jovi_api'],
  'Given identity.set_member_percent, when grants are read, then only `jovi_api` may run it'
);

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, to_regprocedure('identity.set_business_split(uuid,smallint)')::oid, 'EXECUTE')),
  array['jovi_api'],
  'Given identity.set_business_split, when grants are read, then only `jovi_api` may run it'
);

select pg_temp.as_user(pg_temp.u('a0'));
select ok(
  pg_temp.fails_with(
    $q$update identity.memberships set tech_percent = 90 where business_id = '00000000-0000-0000-0000-00000001100a'$q$, '42501')
  and pg_temp.fails_with(
    $q$update identity.businesses set default_tech_percent = 90 where id = '00000000-0000-0000-0000-00000001100a'$q$, '42501'),
  'Given the `authenticated` role, when it tries to update identity.memberships or identity.businesses directly, then it is refused'
);
select pg_temp.as_owner();

select * from finish();
rollback;
