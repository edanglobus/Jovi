-- B65 acceptance: the owner's split percent on one job. Spec: agent-os/specs/2026-12-15-0628-job-percent
-- The API calls jobs.set_job_percent, jobs.close_view, jobs.close_job and jobs.close_peek as the
-- role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

-- Fixtures, written as the database owner. Olive owns Key Pro (default 30%); Ann (35%) and Dan
-- (no own percent) are its techs. Bob owns Bob Locks. Cal is in no business. Gil owns Gone Co,
-- removed.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000650a0', '+15550065010', now()),
  ('00000000-0000-0000-0000-0000000650a1', '+15550065011', now()),
  ('00000000-0000-0000-0000-0000000650a2', '+15550065012', now()),
  ('00000000-0000-0000-0000-0000000650b0', '+15550065020', now()),
  ('00000000-0000-0000-0000-0000000650c0', '+15550065030', now()),
  ('00000000-0000-0000-0000-0000000650d0', '+15550065040', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000650a0', '+15550065010', 'Olive'),
  ('00000000-0000-0000-0000-0000000650a1', '+15550065011', 'Ann'),
  ('00000000-0000-0000-0000-0000000650a2', '+15550065012', 'Dan'),
  ('00000000-0000-0000-0000-0000000650b0', '+15550065020', 'Bob'),
  ('00000000-0000-0000-0000-0000000650c0', '+15550065030', 'Cal'),
  ('00000000-0000-0000-0000-0000000650d0', '+15550065040', 'Gil');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000006500a', 'Key Pro', 'America/New_York', 30),
  ('00000000-0000-0000-0000-00000006500b', 'Bob Locks', 'America/Chicago', 35),
  ('00000000-0000-0000-0000-00000006500c', 'Gone Co', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000650ad', '00000000-0000-0000-0000-00000006500a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000650ae', '00000000-0000-0000-0000-00000006500a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000650bd', '00000000-0000-0000-0000-00000006500b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000650cd', '00000000-0000-0000-0000-00000006500c', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select o.b, o.r, p.key
    from identity.permissions p,
         (values ('00000000-0000-0000-0000-00000006500a'::uuid, '00000000-0000-0000-0000-0000000650ad'::uuid),
                 ('00000000-0000-0000-0000-00000006500b', '00000000-0000-0000-0000-0000000650bd'),
                 ('00000000-0000-0000-0000-00000006500c', '00000000-0000-0000-0000-0000000650cd')) o(b, r)
  union all
  select '00000000-0000-0000-0000-00000006500a', '00000000-0000-0000-0000-0000000650ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active, deleted_at) values
  ('00000000-0000-0000-0000-00000006500a', '00000000-0000-0000-0000-0000000650a0', '00000000-0000-0000-0000-0000000650ad', null, true, null),
  ('00000000-0000-0000-0000-00000006500a', '00000000-0000-0000-0000-0000000650a1', '00000000-0000-0000-0000-0000000650ae', 35, true, null),
  ('00000000-0000-0000-0000-00000006500a', '00000000-0000-0000-0000-0000000650a2', '00000000-0000-0000-0000-0000000650ae', null, true, null),
  ('00000000-0000-0000-0000-00000006500b', '00000000-0000-0000-0000-0000000650b0', '00000000-0000-0000-0000-0000000650bd', null, true, null),
  ('00000000-0000-0000-0000-00000006500c', '00000000-0000-0000-0000-0000000650d0', '00000000-0000-0000-0000-0000000650cd', null, true, null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000650e1', '00000000-0000-0000-0000-00000006500a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000650e2', '00000000-0000-0000-0000-00000006500b', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000650e3', '00000000-0000-0000-0000-00000006500c', 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000650f1', '00000000-0000-0000-0000-00000006500a', '+15551112222', 'Carla', '1 Main St', 1),
  ('00000000-0000-0000-0000-0000000650f2', '00000000-0000-0000-0000-00000006500b', '+15551113333', 'Dora', '2 Elm St', 1),
  ('00000000-0000-0000-0000-0000000650f3', '00000000-0000-0000-0000-00000006500c', '+15551114444', 'Fay', '3 Oak St', 1);
-- Key Pro jobs: c1 new, c2 offered, c3 accepted, c4 on the way, c5 arrived (the five open
-- statuses); c6 new, taken later by Ann; d1..d8 are closed by the tests; e1 is for the preview;
-- e2 removed. f1 is Bob Locks', f2 is Gone Co's.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000650' || n)::uuid, '00000000-0000-0000-0000-00000006500a',
         '00000000-0000-0000-0000-0000000650f1', '00000000-0000-0000-0000-0000000650e1', '1 Main St',
         '00000000-0000-0000-0000-0000000650a0'
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'e1', 'e2']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000650f1', '00000000-0000-0000-0000-00000006500b',
   '00000000-0000-0000-0000-0000000650f2', '00000000-0000-0000-0000-0000000650e2', '2 Elm St',
   '00000000-0000-0000-0000-0000000650b0'),
  ('00000000-0000-0000-0000-0000000650f2', '00000000-0000-0000-0000-00000006500c',
   '00000000-0000-0000-0000-0000000650f3', '00000000-0000-0000-0000-0000000650e3', '3 Oak St',
   '00000000-0000-0000-0000-0000000650d0');
update identity.businesses set deleted_at = now() where id = '00000000-0000-0000-0000-00000006500c';

-- The database owner walks a job along legal moves.
create function pg_temp.walk(n text, tech uuid, statuses text[]) returns void language plpgsql as $$
declare
  s text;
begin
  update jobs.jobs set tech_id = tech where id = pg_temp.j(n);
  foreach s in array statuses loop
    update jobs.jobs set status = s where id = pg_temp.j(n);
  end loop;
end
$$;
create function pg_temp.j(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000650' || n)::uuid
$$;
create function pg_temp.u(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000650' || n)::uuid
$$;
create function pg_temp.b(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-00000006500' || n)::uuid
$$;

select pg_temp.walk('c2', null, array['offered']);
select pg_temp.walk('c3', pg_temp.u('a1'), array['accepted']);
select pg_temp.walk('c4', pg_temp.u('a1'), array['accepted', 'on_the_way']);
select pg_temp.walk('c5', pg_temp.u('a1'), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d1', pg_temp.u('a1'), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d2', pg_temp.u('a2'), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d3', pg_temp.u('a1'), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d4', pg_temp.u('a1'), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d5', pg_temp.u('a1'), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d6', pg_temp.u('a1'), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d8', pg_temp.u('a2'), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('e1', pg_temp.u('a1'), array['accepted', 'on_the_way', 'arrived']);
update jobs.jobs set deleted_at = now() where id = pg_temp.j('e2');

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
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

-- A percent of null clears it. The business is Key Pro unless given.
create function pg_temp.set_pct(n text, percent int, business uuid default pg_temp.b('a')) returns jsonb
language sql as $$
  select pg_temp.call(format('select jobs.set_job_percent(%L, %L, %s::smallint)',
                             business, pg_temp.j(n), coalesce(percent::text, 'null')))
$$;

-- Reads as the database owner.
-- PL/pgSQL, so the file loads before the column exists and each test fails on its own.
create function pg_temp.pct_of(n text) returns text language plpgsql security definer as $$
declare
  answer text;
begin
  execute 'select coalesce(job_percent::text, ''null'') from jobs.jobs where id = $1' into answer using pg_temp.j(n);
  return answer;
exception when others then
  return 'error ' || sqlstate;
end
$$;
create function pg_temp.pct_audit_rows(n text) returns int language sql security definer as $$
  select count(*)::int from audit.log
   where action = 'jobs.jobs.update' and row_id = pg_temp.j(n) and 'job_percent' = any(changed_columns)
$$;
create function pg_temp.entries_count() returns int language sql security definer as $$
  select count(*)::int from ledger.entries where business_id = pg_temp.b('a')
$$;

-- Closes a job the way the API does: close_view gives the job's, tech's and business percents,
-- pickSplitPercent takes the first that is set, and close_job saves that split and its ledger line.
-- Shares: the tech gets the parts they paid plus the percent of what is left after all parts.
create function pg_temp.close(n text, amount bigint, parts jsonb default '[]', paid_to text default 'business')
returns jsonb language plpgsql as $$
declare
  view jsonb := jobs.close_view(pg_temp.b('a'), pg_temp.j(n), 'done');
  pct int := coalesce((view ->> 'job_percent')::int, (view ->> 'tech_percent')::int, (view ->> 'business_percent')::int);
  all_parts bigint := coalesce((select sum((p ->> 'cost_cents')::bigint * (p ->> 'quantity')::bigint)
                                  from jsonb_array_elements(parts) p), 0);
  tech_parts bigint := coalesce((select sum((p ->> 'cost_cents')::bigint * (p ->> 'quantity')::bigint)
                                   from jsonb_array_elements(parts) p where p ->> 'paid_by' = 'tech'), 0);
  tech_share bigint := tech_parts + (amount - all_parts) * pct / 100;
begin
  return jobs.close_job(pg_temp.b('a'), pg_temp.j(n), 'done',
    jsonb_build_object('amount_cents', amount, 'parts', parts,
      'payment_method', case paid_to when 'business' then 'card' else 'cash' end,
      'paid_to', paid_to, 'tech_percent', pct, 'tech_share_cents', tech_share,
      'business_share_cents', amount - tech_share,
      'balance_change_cents', case paid_to when 'tech' then tech_share - amount else tech_share end), null);
end
$$;
-- A closed job's saved percent, shares and ledger line, read as the database owner.
create function pg_temp.closed(n text) returns text language sql security definer as $$
  select format('%s%% tech %s business %s ledger %s', j.tech_percent, j.tech_share_cents,
                j.business_share_cents, ledger.job_move_cents(j.id))
    from jobs.jobs j where j.id = pg_temp.j(n)
$$;
-- The whole state of a job and its ledger lines, for "nothing changed" checks.
create function pg_temp.state_of(n text) returns jsonb language sql security definer as $$
  select jsonb_build_object('job', (select to_jsonb(j) - 'updated_at' from jobs.jobs j where j.id = pg_temp.j(n)),
                            'entries', (select count(*) from ledger.entries e where e.job_id = pg_temp.j(n)))
$$;

-- Set and clear -------------------------------------------------------------------------------

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table first_answer as select pg_temp.set_pct('c5', 50) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', (answer ->> 'job_percent')::int, pg_temp.pct_of('c5') from first_answer$$,
  $$values ('changed', 50, '50')$$,
  'Given an open job with no percent, when the owner sets its percent to 50, then the answer shows jobPercent 50'
);

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table again_answer as select pg_temp.set_pct('c5', 50) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select a.answer = f.answer, pg_temp.pct_audit_rows('c5') from first_answer f, again_answer a$$,
  $$values (true, 1)$$,
  'Given a job at 50%, when the owner sends 50 again, then they get 200 with the same answer and no new audit row'
);

select results_eq(
  $$select count(*)::int, min(actor_user_id::text), bool_and('job_percent' = any(changed_columns)),
           min(before ->> 'job_percent'), min(after ->> 'job_percent'), min(before::text) is not null
      from audit.log
     where action = 'jobs.jobs.update' and row_id = pg_temp.j('c5') and 'job_percent' = any(changed_columns)$$,
  $$values (1, '00000000-0000-0000-0000-0000000650a0', true, null, '50', true)$$,
  'Given the owner changed a job''s percent from null to 50, when the audit log is read, then it has one update row on jobs.jobs by the owner naming job_percent, with old null and new 50 not masked'
);

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table null_answer as select pg_temp.set_pct('c5', null) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', answer -> 'job_percent', pg_temp.pct_of('c5') from null_answer$$,
  $$values ('changed', 'null'::jsonb, 'null')$$,
  'Given a job at 50%, when the owner sets its percent to null, then the answer shows jobPercent null'
);

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table edge_answers as select pg_temp.set_pct('c5', 0) as zero, pg_temp.set_pct('c4', 100) as hundred;
select pg_temp.as_owner();
select results_eq(
  $$select zero ->> 'outcome', hundred ->> 'outcome', pg_temp.pct_of('c5'), pg_temp.pct_of('c4') from edge_answers$$,
  $$values ('changed', 'changed', '0', '100')$$,
  'Given an open job, when the owner sets its percent to 0 or to 100, then it is saved'
);

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table status_answers as select
  array[pg_temp.set_pct('c1', 50) ->> 'outcome', pg_temp.set_pct('c2', 50) ->> 'outcome',
        pg_temp.set_pct('c3', 50) ->> 'outcome', pg_temp.set_pct('c4', 50) ->> 'outcome',
        pg_temp.set_pct('c5', 50) ->> 'outcome'] as outcomes;
select pg_temp.as_owner();
select results_eq(
  $$select outcomes, array[pg_temp.pct_of('c1'), pg_temp.pct_of('c2'), pg_temp.pct_of('c3'),
                           pg_temp.pct_of('c4'), pg_temp.pct_of('c5')] from status_answers$$,
  $$values (array['changed', 'changed', 'changed', 'changed', 'changed'], array['50', '50', '50', '50', '50'])$$,
  'Given a job in each open status (new, offered, accepted, on the way, arrived), when the owner sets its percent, then it is saved'
);

-- The close uses it ---------------------------------------------------------------------------

-- k1: Ann 35%, default 30%, job 50%, $200 with $40 parts paid by the tech.
select pg_temp.as_caller(pg_temp.u('a0'));
select pg_temp.set_pct('d1', 50);
select pg_temp.as_caller(pg_temp.u('a1'));
create temp table close_one as select pg_temp.close('d1', 20000,
  '[{"name": "Cylinder", "quantity": 1, "cost_cents": 4000, "paid_by": "tech"}]', 'business') as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', pg_temp.closed('d1') from close_one$$,
  $$values ('closed', '50% tech 12000 business 8000 ledger 12000')$$,
  'Given a tech at 35%, a business default of 30% and a job at 50%, when the tech closes it for $200 with $40 parts paid by the tech, then the tech share is $120 ($40 + 50% of $160), the job keeps tech_percent 50 and the ledger line matches'
);

-- k2: Dan has no own percent, the default is 30, job 0%, $100.
select pg_temp.as_caller(pg_temp.u('a0'));
select pg_temp.set_pct('d2', 0);
select pg_temp.as_caller(pg_temp.u('a2'));
create temp table close_two as select pg_temp.close('d2', 10000) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', pg_temp.closed('d2') from close_two$$,
  $$values ('closed', '0% tech 0 business 10000 ledger 0')$$,
  'Given a tech with no own percent, a default of 30% and a job at 0%, when the job is closed for $100, then the tech share is $0 and the business share $100'
);

-- k3: job 100%, $40 job, $50 parts paid by the business.
select pg_temp.as_caller(pg_temp.u('a0'));
select pg_temp.set_pct('d3', 100);
select pg_temp.as_caller(pg_temp.u('a1'));
create temp table close_three as select pg_temp.close('d3', 4000,
  '[{"name": "Lock", "quantity": 1, "cost_cents": 5000, "paid_by": "business"}]') as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', pg_temp.closed('d3') from close_three$$,
  $$values ('closed', '100% tech -1000 business 5000 ledger -1000')$$,
  'Given a job at 100% closed for $40 with $50 parts paid by the business, then the tech carries the whole $10 loss (tech share -$10)'
);

-- k4: set to 50, then to null; Ann's own 35 counts.
select pg_temp.as_caller(pg_temp.u('a0'));
select pg_temp.set_pct('d4', 50);
select pg_temp.set_pct('d4', null);
select pg_temp.as_caller(pg_temp.u('a1'));
create temp table close_four as select pg_temp.close('d4', 20000) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', pg_temp.closed('d4') from close_four$$,
  $$values ('closed', '35% tech 7000 business 13000 ledger 7000')$$,
  'Given a job whose percent was set to 50 and then to null, when it is closed, then the tech''s percent is used'
);

-- k5 (Ann, no job percent) and k8 (Dan, no own percent): the split as before.
select pg_temp.as_caller(pg_temp.u('a1'));
create temp table close_five as select pg_temp.close('d5', 20000) as answer;
select pg_temp.as_caller(pg_temp.u('a2'));
create temp table close_eight as select pg_temp.close('d8', 20000) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select pg_temp.closed('d5'), pg_temp.closed('d8') from close_five, close_eight$$,
  $$values ('35% tech 7000 business 13000 ledger 7000', '30% tech 6000 business 14000 ledger 6000')$$,
  'Given a job with no percent, when it is closed, then the split is the same as before this item (tech percent, else the default)'
);

-- n2: no tech yet; the owner sets 50; Ann takes it and closes it.
select pg_temp.as_caller(pg_temp.u('a0'));
create temp table early_answer as select pg_temp.set_pct('c6', 50) as answer;
select pg_temp.as_owner();
select pg_temp.walk('c6', pg_temp.u('a1'), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.as_caller(pg_temp.u('a1'));
create temp table close_n2 as select pg_temp.close('c6', 20000) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select e.answer ->> 'outcome', c.answer ->> 'outcome', pg_temp.closed('c6')
      from early_answer e, close_n2 c$$,
  $$values ('changed', 'closed', '50% tech 10000 business 10000 ledger 10000')$$,
  'Given a job with no tech yet (new or offered), when the owner sets its percent to 50 and a tech later closes it, then the split uses 50'
);

-- k6: job 50%, closed as customer canceled.
select pg_temp.as_caller(pg_temp.u('a0'));
select pg_temp.set_pct('d6', 50);
create temp table entries_before as select pg_temp.entries_count() as n;
select pg_temp.as_caller(pg_temp.u('a1'));
create temp table cancel_answer as select jobs.close_job(pg_temp.b('a'), pg_temp.j('d6'), 'customer_canceled', null, 'No one home') as answer;
select pg_temp.as_owner();
select results_eq(
  $$select a.answer ->> 'outcome', pg_temp.entries_count() = b.n, coalesce(ledger.job_move_cents(pg_temp.j('d6')), 0),
           (select j.status from jobs.jobs j where j.id = pg_temp.j('d6'))
      from cancel_answer a, entries_before b$$,
  $$values ('closed', true, 0::bigint, 'canceled')$$,
  'Given a job at 50% that the tech closes as customer canceled, then no money is written, as before'
);

-- p1: job 50%, Ann 35%, default 30: the preview door shows the job percent.
select pg_temp.as_caller(pg_temp.u('a0'));
select pg_temp.set_pct('e1', 50);
select pg_temp.as_caller(pg_temp.u('a1'));
create temp table peek_answer as select ledger.close_preview_view(pg_temp.b('a'), pg_temp.j('e1')) as answer,
  jobs.close_view(pg_temp.b('a'), pg_temp.j('e1'), 'done') as view;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', (answer ->> 'job_percent')::int, (answer ->> 'tech_percent')::int,
           (view ->> 'job_percent')::int from peek_answer$$,
  $$values ('ready', 50, 35, 50)$$,
  'Given a job at 50%, when the close preview is asked, then it shows techPercent 50 and the shares close would write (close_preview_view and close_view answer job_percent 50)'
);

-- Closed jobs keep their percent --------------------------------------------------------------

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table done_before as select pg_temp.state_of('d1') as state, pg_temp.pct_of('d1') as pct;
create temp table done_answer as select pg_temp.set_pct('d1', 10) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select a.answer ->> 'outcome', pg_temp.state_of('d1') = b.state, pg_temp.pct_of('d1') = b.pct,
           pg_temp.closed('d1')
      from done_answer a, done_before b$$,
  $$values ('illegal', true, true, '50% tech 12000 business 8000 ledger 12000')$$,
  'Given a done job, when the owner sets its percent, then they get 409 `illegal_status_change` and the job, its shares and its ledger line are unchanged'
);

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table canceled_before as select pg_temp.state_of('d6') as state;
create temp table canceled_answer as select pg_temp.set_pct('d6', 10) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select a.answer ->> 'outcome', pg_temp.state_of('d6') = b.state from canceled_answer a, canceled_before b$$,
  $$values ('illegal', true)$$,
  'Given a canceled job, when the owner sets its percent, then they get 409 `illegal_status_change`'
);

-- The API's amount correction: correct_view gives the saved percent, the API splits with it, then
-- correct_amount saves the new shares. $300 with the $40 tech parts at 50%: tech 4000 + 50% of 26000.
select pg_temp.as_caller(pg_temp.u('a0'));
create temp table correct_view_one as select jobs.correct_view(pg_temp.b('a'), pg_temp.j('d1')) as answer;
create temp table correct_one as
  select jobs.correct_amount(pg_temp.b('a'), pg_temp.j('d1'),
    jsonb_build_object('amount_cents', 30000, 'tech_share_cents', 17000,
                       'business_share_cents', 13000, 'balance_change_cents', 17000,
                       'reason', 'Price fixed')) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select v.answer ->> 'outcome', (v.answer ->> 'tech_percent')::int, c.answer ->> 'outcome',
           (c.answer ->> 'correction_cents')::int, pg_temp.closed('d1'),
           (select string_agg(e.kind || ' ' || e.cents, ',') from ledger.entries e
             where e.job_id = pg_temp.j('d1') and e.kind = 'correction')
      from correct_view_one v, correct_one c$$,
  $$values ('ready', 50, 'corrected', 5000, '50% tech 17000 business 13000 ledger 17000', 'correction 5000')$$,
  'Given a job closed at 50% (job percent), when the owner corrects its amount, then the correction splits with 50'
);

-- Percent change on an open job: no ledger line.
select pg_temp.as_caller(pg_temp.u('a0'));
create temp table ledger_before as select pg_temp.entries_count() as n, ledger.balances(pg_temp.b('a')) as balances;
select pg_temp.set_pct('c1', 60);
select pg_temp.set_pct('c1', null);
create temp table ledger_after as select pg_temp.entries_count() as n, ledger.balances(pg_temp.b('a')) as balances;
select pg_temp.as_owner();
select results_eq(
  $$select b.n = a.n, b.balances = a.balances from ledger_before b, ledger_after a$$,
  $$values (true, true)$$,
  'Given a job percent change, when it is saved, then no ledger line is written'
);

-- Errors ---------------------------------------------------------------------------------------

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table bad_before as select pg_temp.state_of('c2') as state;
create temp table bad_answers as select
  pg_temp.set_pct('c2', 101) ->> 'outcome' as high, pg_temp.set_pct('c2', -1) ->> 'outcome' as low;
select pg_temp.as_owner();
select results_eq(
  $$select a.high, a.low, pg_temp.state_of('c2') = b.state from bad_answers a, bad_before b$$,
  $$values ('invalid_percent', 'invalid_percent', true)$$,
  'Given the database function, when it gets a percent outside 0-100, then it answers `invalid_percent` and nothing changes'
);

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table missing_answers as select
  pg_temp.set_pct('e2', 40) ->> 'outcome' as removed,
  pg_temp.set_pct('f1', 40) ->> 'outcome' as other_business,
  pg_temp.call(format('select jobs.set_job_percent(%L, %L, 40::smallint)', pg_temp.b('a'),
                      '00000000-0000-0000-0000-0000000650ff')) ->> 'outcome' as unknown;
select pg_temp.as_owner();
select results_eq(
  $$select removed, other_business, unknown, pg_temp.pct_of('e2'), pg_temp.pct_of('f1') from missing_answers$$,
  $$values ('not_found', 'not_found', 'not_found', 'null', 'null')$$,
  'Given a jobId that does not exist, a removed (soft deleted) job, or a job of another business, when the owner sets its percent, then 404 `not_found`'
);

-- Permissions ----------------------------------------------------------------------------------

select pg_temp.as_caller(pg_temp.u('a1'));
create temp table tech_answers as select
  pg_temp.set_pct('e1', 90) ->> 'error' as own, pg_temp.set_pct('c1', 90) ->> 'error' as other;
select pg_temp.as_owner();
select results_eq(
  $$select own, other, pg_temp.pct_of('e1'), pg_temp.pct_of('c1') from tech_answers$$,
  $$values ('42501', '42501', '50', 'null')$$,
  'Given a tech of the business, when they set the percent of their own job or any job, then they get 403 `permission_denied` and nothing changes'
);

select pg_temp.as_caller(pg_temp.u('b0'));
create temp table bob_answer as select pg_temp.set_pct('c1', 90) ->> 'error' as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer, pg_temp.pct_of('c1') from bob_answer$$,
  $$values ('42501', 'null')$$,
  'Given the owner of business A, when they set the percent of a job in business B, then they get 404 `not_found` and B''s job is unchanged (the database refuses the same way)'
);

select pg_temp.as_caller(pg_temp.u('c0'));
create temp table cal_answer as select pg_temp.set_pct('c1', 90) ->> 'error' as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer, pg_temp.pct_of('c1') from cal_answer$$,
  $$values ('42501', 'null')$$,
  'Given a signed-in person with no business, when they call the route, then they get 403 `no_business` (the database refuses)'
);

select pg_temp.as_caller(pg_temp.u('d0'));
create temp table gil_answer as select
  pg_temp.set_pct('f2', 90, pg_temp.b('c')) ->> 'error' as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer, pg_temp.pct_of('f2') from gil_answer$$,
  $$values ('42501', 'null')$$,
  'Given a removed business and a token issued before the removal (up to one hour old), when its owner sets a job''s percent, then 403 `permission_denied` and nothing changes, same as other routes (derived)'
);

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, to_regprocedure('jobs.set_job_percent(uuid,uuid,smallint)')::oid, 'EXECUTE')),
  array['jovi_api'],
  'Given the function, when grants are read, then only `jovi_api` may run it'
);

select pg_temp.as_user(pg_temp.u('a0'));
select ok(
  pg_temp.fails_with(
    $q$update jobs.jobs set job_percent = 90 where business_id = '00000000-0000-0000-0000-00000006500a'$q$, '42501'),
  'Given the `authenticated` role, when it tries to update jobs.jobs.job_percent directly, then it is refused'
);
select pg_temp.as_owner();

select * from finish();
rollback;
