-- B298 acceptance: tech percent per job type. Spec: agent-os/specs/2026-12-20-1830-job-type-percent
-- The API calls jobs.set_job_type_percent, jobs.job_type_percents, jobs.close_view, jobs.close_job,
-- ledger.close_preview_view and jobs.job_percent_peek as the role jovi_api, with the caller's
-- token claims set. Order: job percent, then job type percent, then tech, then business default.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Ids: 00000000-0000-0000-0000-000000298xxx.
create function pg_temp.id(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-000000298' || n)::uuid
$$;

-- Fixtures, written as the database owner. Olive owns Key Pro (default 35%); Ann (30%) is its
-- tech. Bob owns Bob Locks. Cal is in no business.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550298010', now()),
  (pg_temp.id('a01'), '+15550298011', now()),
  (pg_temp.id('b00'), '+15550298020', now()),
  (pg_temp.id('c00'), '+15550298030', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550298010', 'Olive'),
  (pg_temp.id('a01'), '+15550298011', 'Ann'),
  (pg_temp.id('b00'), '+15550298020', 'Bob'),
  (pg_temp.id('c00'), '+15550298030', 'Cal');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('a0a'), 'Key Pro', 'America/New_York', 35),
  (pg_temp.id('b0b'), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('a0a'), 'owner', 'Owner'),
  (pg_temp.id('ae0'), pg_temp.id('a0a'), 'technician', 'Technician'),
  (pg_temp.id('bd0'), pg_temp.id('b0b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select o.b, o.r, p.key
    from identity.permissions p,
         (values (pg_temp.id('a0a'), pg_temp.id('ad0')), (pg_temp.id('b0b'), pg_temp.id('bd0'))) o(b, r)
  union all
  select pg_temp.id('a0a'), pg_temp.id('ae0'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  (pg_temp.id('a0a'), pg_temp.id('a00'), pg_temp.id('ad0'), null, true),
  (pg_temp.id('a0a'), pg_temp.id('a01'), pg_temp.id('ae0'), 30, true),
  (pg_temp.id('b0b'), pg_temp.id('b00'), pg_temp.id('bd0'), null, true);
-- Key Pro types, in list order: e01 Car lockout (jobs use it), e02 Safe opening (no job), e03
-- Rekey (archived below, 40%), e04 Gate (renamed by a test), e05 Mailbox (40%, renamed by a test),
-- e06 Deadbolt (40%), e07 Peephole (25%), e08 Lockbox (40%). eb1 is Bob Locks'.
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, sort) values
  (pg_temp.id('e01'), pg_temp.id('a0a'), 'car_lockout', 'Car lockout', 'car', 30, 1),
  (pg_temp.id('e02'), pg_temp.id('a0a'), 'safe_opening', 'Safe opening', 'safe', 30, 2),
  (pg_temp.id('e03'), pg_temp.id('a0a'), 'rekey', 'Rekey', 'key', 30, 3),
  (pg_temp.id('e04'), pg_temp.id('a0a'), 'gate', 'Gate', 'wrench', 30, 4),
  (pg_temp.id('e05'), pg_temp.id('a0a'), 'mailbox', 'Mailbox', 'wrench', 30, 5),
  (pg_temp.id('e06'), pg_temp.id('a0a'), 'deadbolt', 'Deadbolt', 'wrench', 30, 6),
  (pg_temp.id('e07'), pg_temp.id('a0a'), 'peephole', 'Peephole', 'wrench', 30, 7),
  (pg_temp.id('e08'), pg_temp.id('a0a'), 'lockbox', 'Lockbox', 'wrench', 30, 8),
  (pg_temp.id('eb1'), pg_temp.id('b0b'), 'car_lockout', 'Car lockout', 'car', 30, 1);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('f01'), pg_temp.id('a0a'), '+15551298222', 'Carla', '1 Main St', 1),
  (pg_temp.id('f02'), pg_temp.id('b0b'), '+15551298333', 'Dora', '2 Elm St', 1);
-- Key Pro jobs and their types: 101 new (e01), 102 (e01), 103 (e03), 104 (e04), 105 (e05),
-- 106 (e06, moved to e07 below), 108 (e08), 109 (e01, for the previews). 1b1 is Bob Locks'.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select pg_temp.id(n), pg_temp.id('a0a'), pg_temp.id('f01'), pg_temp.id(t), '1 Main St', pg_temp.id('a00')
    from (values ('101', 'e01'), ('102', 'e01'), ('103', 'e03'), ('104', 'e04'), ('105', 'e05'),
                 ('106', 'e06'), ('108', 'e08'), ('109', 'e01')) j(n, t);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  (pg_temp.id('1b1'), pg_temp.id('b0b'), pg_temp.id('f02'), pg_temp.id('eb1'), '2 Elm St', pg_temp.id('b00'));

-- The database owner walks a job to arrived with Ann.
create function pg_temp.arrive(n text) returns void language plpgsql as $$
declare
  s text;
begin
  update jobs.jobs set tech_id = pg_temp.id('a01') where id = pg_temp.id(n);
  foreach s in array array['accepted', 'on_the_way', 'arrived'] loop
    update jobs.jobs set status = s where id = pg_temp.id(n);
  end loop;
end
$$;
select pg_temp.arrive(n) from unnest(array['102', '103', '104', '105', '106', '108', '109']) n;

-- The database owner sets a type's percent straight in the row (fixtures only). PL/pgSQL with a
-- catch, so the file loads before the column exists and each test fails on its own.
create function pg_temp.put_pct(t text, percent int) returns void language plpgsql as $$
begin
  execute 'update jobs.job_types set tech_percent = $1 where id = $2' using percent, pg_temp.id(t);
exception when others then
  null;
end
$$;
select pg_temp.put_pct('e03', 40), pg_temp.put_pct('e05', 40), pg_temp.put_pct('e06', 40),
       pg_temp.put_pct('e07', 25), pg_temp.put_pct('e08', 40);
-- Rekey archived (no newer version); job 106 moved from Deadbolt (40%) to Peephole (25%).
update jobs.job_types set deleted_at = now() where id = pg_temp.id('e03');
update jobs.jobs set job_type_id = pg_temp.id('e07') where id = pg_temp.id('106');

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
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

-- Sets a type's percent (null clears) as the current caller. The business is Key Pro unless given.
create function pg_temp.set_tp(t uuid, percent int, business uuid default pg_temp.id('a0a')) returns jsonb
language sql as $$
  select pg_temp.call(format('select jobs.set_job_type_percent(%L, %L, %s::smallint)',
                             business, t, coalesce(percent::text, 'null')))
$$;
create function pg_temp.list_tp(business uuid default pg_temp.id('a0a')) returns jsonb language sql as $$
  select pg_temp.call(format('select jobs.job_type_percents(%L)', business))
$$;

-- The items of a JSON array; none for an error answer, so a missing function fails its own test.
create function pg_temp.items(answer jsonb) returns setof jsonb language sql as $$
  select jsonb_array_elements(case jsonb_typeof(answer) when 'array' then answer else '[]' end)
$$;

-- Reads as the database owner.
create function pg_temp.pct_of(t uuid) returns text language plpgsql security definer as $$
declare
  answer text;
begin
  execute 'select coalesce(tech_percent::text, ''null'') from jobs.job_types where id = $1' into answer using t;
  return answer;
exception when others then
  return 'error ' || sqlstate;
end
$$;
create function pg_temp.type_audit_rows(t uuid) returns int language sql security definer as $$
  select count(*)::int from audit.log
   where action = 'jobs.job_types.update' and row_id = t and 'tech_percent' = any(changed_columns)
$$;
create function pg_temp.type_rows() returns int language sql security definer as $$
  select count(*)::int from jobs.job_types where business_id = pg_temp.id('a0a')
$$;

-- Closes a job the way the API does: close_view gives the job's, job type's, tech's and business
-- percents, pickSplitPercent takes the first that is set, and close_job saves that split and its
-- ledger line. Shares: the tech gets the parts they paid plus the percent of what is left.
create function pg_temp.close(n text, amount bigint, parts jsonb default '[]') returns jsonb
language plpgsql as $$
declare
  view jsonb := jobs.close_view(pg_temp.id('a0a'), pg_temp.id(n), 'done');
  pct int := coalesce((view ->> 'job_percent')::int, (view ->> 'job_type_percent')::int,
                      (view ->> 'tech_percent')::int, (view ->> 'business_percent')::int);
  all_parts bigint := coalesce((select sum((p ->> 'cost_cents')::bigint * (p ->> 'quantity')::bigint)
                                  from jsonb_array_elements(parts) p), 0);
  tech_parts bigint := coalesce((select sum((p ->> 'cost_cents')::bigint * (p ->> 'quantity')::bigint)
                                   from jsonb_array_elements(parts) p where p ->> 'paid_by' = 'tech'), 0);
  tech_share bigint := tech_parts + (amount - all_parts) * pct / 100;
begin
  return jobs.close_job(pg_temp.id('a0a'), pg_temp.id(n), 'done',
    jsonb_build_object('amount_cents', amount, 'parts', parts, 'payment_method', 'card',
      'paid_to', 'business', 'tech_percent', pct, 'tech_share_cents', tech_share,
      'business_share_cents', amount - tech_share, 'balance_change_cents', tech_share), null);
exception when others then
  return jsonb_build_object('error', sqlstate);
end
$$;
-- A closed job's saved percent, shares and ledger line, read as the database owner.
create function pg_temp.closed(n text) returns text language sql security definer as $$
  select format('%s%% tech %s business %s ledger %s', j.tech_percent, j.tech_share_cents,
                j.business_share_cents, ledger.job_move_cents(j.id))
    from jobs.jobs j where j.id = pg_temp.id(n)
$$;

-- Set and read -------------------------------------------------------------------------------

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table set_forty as select pg_temp.set_tp(pg_temp.id('e01'), 40) as answer, pg_temp.list_tp() as list;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', answer ->> 'job_type_id', answer ->> 'name', (answer ->> 'tech_percent')::int,
           (select (p ->> 'tech_percent')::int from pg_temp.items(list) p
             where p ->> 'job_type_id' = pg_temp.id('e01')::text),
           pg_temp.pct_of(pg_temp.id('e01'))
      from set_forty$$,
  $$values ('changed', pg_temp.id('e01')::text, 'Car lockout', 40, 40, '40')$$,
  'Given an owner and a live job type, when they set its percent to 40, then the answer is `{ jobTypeId, name, techPercent: 40 }` and `listJobTypePercents` shows 40 for it'
);

select pg_temp.as_caller(pg_temp.id('a00'));
select pg_temp.set_tp(pg_temp.id('e02'), 40);
create temp table set_null as select pg_temp.set_tp(pg_temp.id('e02'), null) as answer, pg_temp.list_tp() as list;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', answer -> 'tech_percent',
           (select p -> 'tech_percent' from pg_temp.items(list) p
             where p ->> 'job_type_id' = pg_temp.id('e02')::text),
           pg_temp.pct_of(pg_temp.id('e02'))
      from set_null$$,
  $$values ('changed', 'null'::jsonb, 'null'::jsonb, 'null')$$,
  'Given a job type with 40%, when the owner sets null, then the answer and the list show null'
);

create temp table before_again as
  select (select updated_at from jobs.job_types where id = pg_temp.id('e01')) as updated_at,
         pg_temp.type_audit_rows(pg_temp.id('e01')) as audits;
select pg_temp.as_caller(pg_temp.id('a00'));
create temp table set_again as select pg_temp.set_tp(pg_temp.id('e01'), 40) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select a.answer = f.answer, pg_temp.type_audit_rows(pg_temp.id('e01')) = b.audits, b.audits,
           (select updated_at from jobs.job_types where id = pg_temp.id('e01')) = b.updated_at
      from set_again a, set_forty f, before_again b$$,
  $$values (true, true, 1, true)$$,
  'Given a job type with 40%, when the owner sets 40 again, then the answer is the same and no row or audit row is written'
);

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table kept_id as select pg_temp.call(format('select jobs.list_job_types(%L)', pg_temp.id('a0a'))) as list;
select pg_temp.as_owner();
select results_eq(
  $$select (select count(*)::int from pg_temp.items(list) t where t ->> 'id' = pg_temp.id('e01')::text),
           (select count(*)::int from pg_temp.items(list) t where t ->> 'key' = 'car_lockout'),
           (select replaced_by is null and deleted_at is null from jobs.job_types where id = pg_temp.id('e01')),
           pg_temp.pct_of(pg_temp.id('e01')), pg_temp.type_rows()
      from kept_id$$,
  $$values (1, 1, true, '40', 8)$$,
  'Given a job type that jobs use, when the owner sets its percent, then the job type keeps its id and `listJobTypes` shows no new version'
);

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table bad_answers as select
  pg_temp.set_tp(pg_temp.id('e01'), 101) as high, pg_temp.set_tp(pg_temp.id('e01'), -1) as low;
select pg_temp.as_owner();
select results_eq(
  $$select high ->> 'outcome', low ->> 'outcome',
           pg_temp.pct_of(pg_temp.id('e01')), pg_temp.type_audit_rows(pg_temp.id('e01'))
      from bad_answers$$,
  $$values ('invalid_percent', 'invalid_percent', '40', 1)$$,
  'Given a percent of 37.5, 101, -1, "40" or no `techPercent` field, when the owner sets it, then 400 `validation_failed` and nothing changes (the database answers `invalid_percent` for 101 and -1)'
);

-- e04 Gate is renamed here (job 104 uses it): e04 is replaced by a newer version.
select pg_temp.as_caller(pg_temp.id('a00'));
create temp table gate_renamed as
  select jobs.edit_job_type(pg_temp.id('a0a'), pg_temp.id('e04'), '{"name": "Gate repair"}') as answer;
create temp table missing_answers as select
  pg_temp.set_tp(pg_temp.id('e03'), 50) ->> 'outcome' as archived,
  pg_temp.set_tp(pg_temp.id('e04'), 50) ->> 'outcome' as replaced,
  pg_temp.set_tp(pg_temp.id('eff'), 50) ->> 'outcome' as missing;
select pg_temp.as_owner();
select results_eq(
  $$select archived, replaced, missing, pg_temp.pct_of(pg_temp.id('e03')), pg_temp.pct_of(pg_temp.id('e04'))
      from missing_answers$$,
  $$values ('not_found', 'not_found', 'not_found', '40', 'null')$$,
  'Given an archived job type, or one replaced by a newer version, or a missing id, when the owner sets its percent, then 404 `not_found`'
);

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table listed as select pg_temp.list_tp() as list;
select pg_temp.as_owner();
select results_eq(
  $$select (select array_agg((p ->> 'name') || ' ' || coalesce(p ->> 'tech_percent', 'null') order by n)
              from pg_temp.items(list) with ordinality p(p, n))
      from listed$$,
  $$values (array['Car lockout 40', 'Safe opening null', 'Gate repair null', 'Mailbox 40',
                  'Deadbolt 40', 'Peephole 25', 'Lockbox 40'])$$,
  'Given live, archived and replaced job types, when the owner lists percents, then only live ones come, in `listJobTypes` order, null where none is set'
);

select pg_temp.as_caller(pg_temp.id('a01'));
create temp table tech_list as select pg_temp.call(format('select jobs.list_job_types(%L)', pg_temp.id('a0a'))) as list;
select pg_temp.as_owner();
select results_eq(
  $$select jsonb_typeof(list), (select count(*)::int from pg_temp.items(list) t
                                  where t ? 'tech_percent' or t ? 'techPercent')
      from tech_list$$,
  $$values ('array', 0)$$,
  'Given a job type with 40%, when a member reads `listJobTypes`, then no percent is in the answer'
);

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table mailbox_renamed as
  select jobs.edit_job_type(pg_temp.id('a0a'), pg_temp.id('e05'), '{"name": "Mailbox lock"}') as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer -> 'job_type' ->> 'id' <> pg_temp.id('e05')::text,
           pg_temp.pct_of((answer -> 'job_type' ->> 'id')::uuid)
      from mailbox_renamed$$,
  $$values (true, '40')$$,
  'Given a job type with 40% that jobs use, when the owner renames it, then the new version has 40%'
);

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table garage_added as
  select jobs.add_job_type(pg_temp.id('a0a'), 'Garage door', 'wrench', 45, null, null) as answer;
create temp table garage_list as select pg_temp.list_tp() as list;
select pg_temp.as_owner();
select results_eq(
  $$select a.answer ->> 'outcome',
           (select coalesce(p -> 'tech_percent', '"missing"') from pg_temp.items(l.list) p
             where p ->> 'job_type_id' = a.answer -> 'job_type' ->> 'id')
      from garage_added a, garage_list l$$,
  $$values ('added', 'null'::jsonb)$$,
  'Given a new job type added with `addJobType`, when the owner lists percents, then its percent is null'
);

select results_eq(
  $$select count(*)::int, min(actor_user_id::text), min(before ->> 'tech_percent'), min(after ->> 'tech_percent')
      from audit.log
     where action = 'jobs.job_types.update' and row_id = pg_temp.id('e01') and 'tech_percent' = any(changed_columns)$$,
  $$values (1, pg_temp.id('a00')::text, null, '40')$$,
  'Given a job type percent change, when the audit log is read, then it has the old and new `tech_percent`'
);

-- Close and previews use the order -----------------------------------------------------------

-- Job 102: type Car lockout 40%, Ann 30%, no job percent; $200 with $40 parts paid by the business.
select pg_temp.as_caller(pg_temp.id('a01'));
create temp table close_two as select pg_temp.close('102', 20000,
  '[{"name": "Cylinder", "quantity": 1, "cost_cents": 4000, "paid_by": "business"}]') as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', pg_temp.closed('102') from close_two$$,
  $$values ('closed', '40% tech 6400 business 13600 ledger 6400')$$,
  'Given an open job of a type with 40%, tech 30%, no job percent, when it closes done at $200 with $40 parts paid by the business, then the tech gets $64, the business $136 ($96 of the split plus its $40 parts back), and the close saves percent 40'
);

-- Job 104 was made on Gate; Gate was renamed (newer version) above; the owner sets 45 on it.
select pg_temp.as_caller(pg_temp.id('a00'));
select pg_temp.set_tp((answer -> 'job_type' ->> 'id')::uuid, 45) from gate_renamed;
select pg_temp.as_caller(pg_temp.id('a01'));
create temp table close_four as select pg_temp.close('104', 10000) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', pg_temp.closed('104') from close_four$$,
  $$values ('closed', '45% tech 4500 business 5500 ledger 4500')$$,
  'Given a job made before its type was renamed, and then 45% set on the new version, when the job closes, then the close uses 45'
);

select pg_temp.as_caller(pg_temp.id('a01'));
create temp table close_three as select pg_temp.close('103', 10000) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', pg_temp.closed('103') from close_three$$,
  $$values ('closed', '40% tech 4000 business 6000 ledger 4000')$$,
  'Given a job of an archived type with 40%, when it closes, then the close uses 40'
);

select pg_temp.as_caller(pg_temp.id('a01'));
create temp table close_six as select pg_temp.close('106', 10000) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', pg_temp.closed('106') from close_six$$,
  $$values ('closed', '25% tech 2500 business 7500 ledger 2500')$$,
  'Given a job moved by `editJob` from a type with 40% to a type with 25%, when it closes, then the close uses 25'
);

-- Job 108 closes at Lockbox's 40%, then the owner sets Lockbox to 20%.
select pg_temp.as_caller(pg_temp.id('a01'));
create temp table close_eight as select pg_temp.close('108', 20000) as answer;
select pg_temp.as_owner();
-- Tech pay (the reports' monthly lines), read as the database owner before and after.
create function pg_temp.pay_now() returns jsonb language sql security definer as $$
  select analytics.tech_pay_lines(pg_temp.id('a0a'),
                                  date_trunc('month', now() at time zone 'America/New_York')::date)
$$;
create temp table pay_before as select pg_temp.pay_now() as pay;
select pg_temp.as_caller(pg_temp.id('a00'));
create temp table eight_before as
  select pg_temp.closed('108') as closed, ledger.balances(pg_temp.id('a0a')) as balances;
create temp table lockbox_twenty as select pg_temp.set_tp(pg_temp.id('e08'), 20) as answer;
create temp table eight_after as
  select pg_temp.call(format('select jobs.correct_view(%L, %L)', pg_temp.id('a0a'), pg_temp.id('108'))) as correct,
         ledger.balances(pg_temp.id('a0a')) as balances;
select pg_temp.as_owner();
select results_eq(
  $$select c.answer ->> 'outcome', t.answer ->> 'tech_percent', b.closed, pg_temp.closed('108') = b.closed,
           a.balances = b.balances, (a.correct ->> 'tech_percent')::int,
           p.pay = pg_temp.pay_now() and p.pay -> 'techs' <> '[]'::jsonb
      from close_eight c, lockbox_twenty t, eight_before b, eight_after a, pay_before p$$,
  $$values ('closed', '20', '40% tech 8000 business 12000 ledger 8000', true, true, 40, true)$$,
  'Given a job closed at the type''s 40%, when the owner changes the type to 20%, then the closed job, its ledger lines, balance (what a settlement pays) and tech pay still use 40, and an amount correction keeps 40'
);

select pg_temp.as_caller(pg_temp.id('a01'));
create temp table preview_view as
  select pg_temp.call(format('select ledger.close_preview_view(%L, %L)', pg_temp.id('a0a'), pg_temp.id('109'))) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', (answer ->> 'job_type_percent')::int from preview_view$$,
  $$values ('ready', 40)$$,
  'Given an open job of a type with 40%, when the close preview is asked, then it splits at 40 (close_preview_view answers job_type_percent 40)'
);

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table percent_peek as
  select pg_temp.call(format('select jobs.job_percent_peek(%L, %L)', pg_temp.id('a0a'), pg_temp.id('109'))) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', answer -> 'job_percent', (answer ->> 'job_type_percent')::int,
           (answer ->> 'tech_percent')::int
      from percent_peek$$,
  $$values ('ready', 'null'::jsonb, 40, 30)$$,
  'Given an open job of a type with 40%, tech 30%, no job percent, when the owner asks `previewJobPercent`, then `followPercent` is 40 and `percent` is 40 (job_percent_peek answers job_type_percent 40)'
);

-- Permissions ----------------------------------------------------------------------------------

select pg_temp.as_caller(pg_temp.id('a01'));
create temp table tech_answers as select
  pg_temp.set_tp(pg_temp.id('e02'), 90) ->> 'error' as set_error, pg_temp.list_tp() ->> 'error' as list_error;
select pg_temp.as_owner();
select results_eq(
  $$select set_error, list_error, pg_temp.pct_of(pg_temp.id('e02')) from tech_answers$$,
  $$values ('42501', '42501', 'null')$$,
  'Given a tech (no `team.manage`), when they set a job type percent or list percents, then 403 `permission_denied`'
);

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table cross_answers as select
  pg_temp.set_tp(pg_temp.id('eb1'), 90) as own_business,
  pg_temp.set_tp(pg_temp.id('eb1'), 90, pg_temp.id('b0b')) ->> 'error' as other_business,
  pg_temp.list_tp(pg_temp.id('b0b')) ->> 'error' as other_list;
select pg_temp.as_owner();
select results_eq(
  $$select own_business ->> 'outcome', other_business, other_list, pg_temp.pct_of(pg_temp.id('eb1')) from cross_answers$$,
  $$values ('not_found', '42501', '42501', 'null')$$,
  'Given an owner of business A, when they set the percent of business B''s job type or list B''s percents, then 404 `not_found` and B is unchanged'
);

select pg_temp.as_caller(pg_temp.id('c00'));
create temp table cal_answers as select
  pg_temp.set_tp(pg_temp.id('e02'), 90) ->> 'error' as set_error, pg_temp.list_tp() ->> 'error' as list_error;
select pg_temp.as_owner();
select results_eq(
  $$select set_error, list_error,
           (select coalesce(array_agg(r order by r), '{}')
              from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
             where has_function_privilege(r, to_regprocedure('jobs.set_job_type_percent(uuid,uuid,smallint)')::oid, 'EXECUTE')
               and has_function_privilege(r, to_regprocedure('jobs.job_type_percents(uuid)')::oid, 'EXECUTE')),
           (select coalesce(array_agg(r order by r), '{}')
              from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
             where has_function_privilege(r, to_regprocedure('jobs.job_type_percent(uuid,uuid)')::oid, 'EXECUTE')),
           to_regprocedure('jobs.job_type_percent(uuid,uuid)') is not null
      from cal_answers$$,
  $$values ('42501', '42501', array['jovi_api'], '{}'::text[], true)$$,
  'Given the database, when `jobs.set_job_type_percent` or `jobs.job_type_percents` is called without `team.manage` live (or for another business), then 42501; only `jovi_api` may execute them, and `jobs.job_type_percent` no one'
);

-- Runs a statement as a member with their own token (role authenticated, as the phone's
-- Supabase client would): 'ok' or the error's sqlstate.
create function pg_temp.direct(person uuid, statement text) returns text language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  execute statement;
  reset role;
  return 'ok';
exception when others then
  reset role;
  return sqlstate;
end
$$;
create temp table direct_reads as select
  pg_temp.direct(pg_temp.id('a01'), 'select tech_percent from jobs.job_types') as tech_percent_tech,
  pg_temp.direct(pg_temp.id('a00'), 'select tech_percent from jobs.job_types') as tech_percent_owner,
  pg_temp.direct(pg_temp.id('a01'), 'select * from jobs.job_types') as star_tech;
select pg_temp.as_owner();
select results_eq(
  $$select tech_percent_tech, tech_percent_owner, star_tech from direct_reads$$,
  $$values ('42501', '42501', '42501')$$,
  'Given a tech or an owner with their own token, when they select `tech_percent` from `jobs.job_types` directly, then 42501 (only the definer functions read it)'
);

create function pg_temp.direct_count(person uuid) returns int language plpgsql as $$
declare
  answer int;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*)::int into answer
    from (select id, business_id, key, name, icon, duration_minutes, price_min_cents,
                 price_max_cents, fields, sort, trade_pack, created_at, updated_at, deleted_at,
                 replaced_by
            from jobs.job_types) t;
  reset role;
  return answer;
exception when others then
  reset role;
  return -1;
end
$$;
select results_eq(
  $$select pg_temp.direct_count(pg_temp.id('a01')) > 0, pg_temp.direct_count(pg_temp.id('b00')) = 1$$,
  $$values (true, true)$$,
  'Given a tech with their own token, when they select the other job type columns directly, then they still read their business''s live types (and Bob only his one)'
);
select pg_temp.as_owner();

select pg_temp.as_caller(pg_temp.id('a01'));
create temp table tech_view as
  select pg_temp.call(format('select jobs.close_view(%L, %L, ''done'')', pg_temp.id('a0a'), pg_temp.id('109'))) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', (answer ->> 'job_type_percent')::int from tech_view$$,
  $$values ('ready', 40)$$,
  'Given a tech closing their own job of a type with 40%, when the close runs, then it uses 40 (the definer close reads the percent; the tech needs no `team.manage`)'
);

select * from finish();
rollback;
