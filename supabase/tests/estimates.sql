-- B332 acceptance: estimates in the database. Spec: agent-os/specs/2026-12-22-1400-estimates
-- B385 (decided by hand) is at the end. Spec: agent-os/specs/2026-12-22-2100-estimate-by-hand
-- B417 (what the person saw) comes after it. Spec: agent-os/specs/2026-12-23-0003-estimate-seen-version
-- B486 (an edit and a send check it too) is last. Spec: agent-os/specs/2026-12-23-0320-estimate-changed-check
-- The route lines are in apps/api/.../estimates.routes.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

-- Fixtures, written as the database owner. Ann owns business A, Bob owns business B.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000332a1', '+15550033201', now()),
  ('00000000-0000-0000-0000-0000000332b1', '+15550033202', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000332a1', '+15550033201', 'Ann'),
  ('00000000-0000-0000-0000-0000000332b1', '+15550033202', 'Bob');
-- With a postal address: a send needs it (B333).
insert into identity.businesses (id, name, time_zone, address_street, address_city, address_region,
                                 address_postal_code, address_country) values
  ('00000000-0000-0000-0000-00000033200a', 'Key Pro', 'America/New_York', '1 Broadway', 'New York', 'NY', '10004', 'US'),
  ('00000000-0000-0000-0000-00000033200b', 'Bob Locks', 'America/Chicago', '1 Elm St', 'Dallas', 'TX', '75001', 'US');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000332ad', '00000000-0000-0000-0000-00000033200a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000332bd', '00000000-0000-0000-0000-00000033200b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000033200a'::uuid, '00000000-0000-0000-0000-0000000332ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000033200b', '00000000-0000-0000-0000-0000000332bd', key
    from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000033200a', '00000000-0000-0000-0000-0000000332a1', '00000000-0000-0000-0000-0000000332ad'),
  ('00000000-0000-0000-0000-00000033200b', '00000000-0000-0000-0000-0000000332b1', '00000000-0000-0000-0000-0000000332bd');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000332e1', '00000000-0000-0000-0000-00000033200a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-0000000332e2', '00000000-0000-0000-0000-00000033200b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000332f1', '00000000-0000-0000-0000-00000033200a', '+15551112222', 'Carla', '1 Main St', 1),
  ('00000000-0000-0000-0000-0000000332f2', '00000000-0000-0000-0000-00000033200a', '+15551113333', 'Erin', '2 Main St', 1),
  ('00000000-0000-0000-0000-0000000332f3', '00000000-0000-0000-0000-00000033200b', '+15551114444', 'Dee', '3 Main St', 1);

create function pg_temp.a() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000033200a'::uuid $$;
create function pg_temp.b() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000033200b'::uuid $$;
-- Job n and estimate n (version 1) share the number n.
create function pg_temp.job(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000003321' || lpad(n::text, 2, '0'))::uuid $$;
create function pg_temp.est(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000003322' || lpad(n::text, 2, '0'))::uuid $$;

-- Jobs 1-19 of business A (15 is the erased customer's), 30 of business B. Quoted price 30000.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, quoted_price_cents)
  select pg_temp.job(n), pg_temp.a(),
         case when n = 15 then '00000000-0000-0000-0000-0000000332f2' else '00000000-0000-0000-0000-0000000332f1' end::uuid,
         '00000000-0000-0000-0000-0000000332e1', '1 Main St', '00000000-0000-0000-0000-0000000332a1', 30000
    from generate_series(1, 19) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, quoted_price_cents)
  values (pg_temp.job(30), pg_temp.b(), '00000000-0000-0000-0000-0000000332f3', '00000000-0000-0000-0000-0000000332e2',
          '3 Main St', '00000000-0000-0000-0000-0000000332b1', 30000);

-- One value as text, or the SQLSTATE when the statement fails, so each line fails on its own.
create function pg_temp.q(stmt text) returns text language plpgsql as $$
declare
  result text;
begin
  execute stmt into result;
  return result;
exception when others then
  return sqlstate;
end
$$;

-- 'ok' when the statement runs, else its SQLSTATE.
create function pg_temp.try(stmt text) returns text language plpgsql as $$
begin
  execute stmt;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;

-- A draft with one line (2 x 4500, tax 825), written as the owner of the database.
create function pg_temp.seed(n int, business uuid default pg_temp.a()) returns void language plpgsql as $$
begin
  insert into jobs.estimates (id, business_id, job_id, number, version, status, tax_basis_points,
                              valid_days, note, subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.est(n), business, pg_temp.job(n), 1000 + n, 1, 'draft', 825, 30, 'Side door',
          9000, 743, 9743, '00000000-0000-0000-0000-0000000332a1');
  insert into jobs.estimate_lines (business_id, estimate_id, position, text, quantity, unit_cents, total_cents)
  values (business, pg_temp.est(n), 1, 'Rekey cylinder', 2, 4500, 9000);
end
$$;

create function pg_temp.mark_sent(n int, ago interval default '0') returns void language plpgsql as $$
begin
  update jobs.estimates
     set status = 'sent', sent_at = now() - ago, valid_until = now() - ago + interval '30 days'
   where id = pg_temp.est(n);
end
$$;

-- Estimates 1-14 (decide lines), 15 (erase), 30 (business B). 1-2 and 7-15 and 30 are sent.
do $$
declare
  n int;
begin
  if to_regclass('jobs.estimates') is null then return; end if;
  foreach n in array array[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15] loop perform pg_temp.seed(n); end loop;
  perform pg_temp.seed(30, pg_temp.b());
  foreach n in array array[1, 2, 3, 5, 6, 7, 8, 9, 15, 30] loop perform pg_temp.mark_sent(n); end loop;
  perform pg_temp.mark_sent(4, interval '40 days');
  update jobs.estimates set status = 'replaced' where id = pg_temp.est(5);
end
$$;
-- Jobs 7 done, 8 canceled, 9 deleted.
update jobs.jobs set status = 'canceled' where id = pg_temp.job(8);
update jobs.jobs set deleted_at = now() where id = pg_temp.job(9);
update jobs.jobs set tech_id = '00000000-0000-0000-0000-0000000332a1' where id = pg_temp.job(7);
update jobs.jobs set status = 'accepted' where id = pg_temp.job(7);
update jobs.jobs set status = 'on_the_way' where id = pg_temp.job(7);
update jobs.jobs set status = 'arrived' where id = pg_temp.job(7);
update jobs.jobs set status = 'done', amount_cents = 100, payment_method = 'cash', paid_to = 'business',
       tech_percent = 0, tech_share_cents = 0, business_share_cents = 100, closed_at = now(),
       closed_by = '00000000-0000-0000-0000-0000000332a1' where id = pg_temp.job(7);

grant usage on schema extensions to jovi_api;

-- The decide call the approve page (B333) makes: the API role with no caller. Answers the jsonb
-- answer as text, or the SQLSTATE.
create function pg_temp.decide(n int, decision text, business uuid default pg_temp.a()) returns text
language plpgsql as $$
declare
  result text;
begin
  perform set_config('request.jwt.claims', '', true);
  set local role jovi_api;
  execute 'select jobs.decide_estimate($1, $2, $3)::text' into result
    using business, pg_temp.est(n), decision;
  reset role;
  return result;
exception when others then
  reset role;
  return sqlstate;
end
$$;
create function pg_temp.outcome(answer text) returns text language plpgsql as $$
begin
  return answer::jsonb ->> 'outcome';
exception when others then
  return answer;
end
$$;

-- status, decided, job's quoted price.
create function pg_temp.state(n int) returns text language sql as $$
  select pg_temp.q(format(
    'select concat_ws('' '', e.status, (e.decided_at is not null)::text, j.quoted_price_cents)
       from jobs.estimates e join jobs.jobs j on j.id = e.job_id where e.id = %L', pg_temp.est(n)))
$$;
create function pg_temp.events(n int) returns text language sql as $$
  select coalesce(string_agg(payload::text, ';'), '') from platform.outbox
   where name = 'EstimateDecided' and payload ->> 'estimateId' = pg_temp.est(n)::text
$$;

-- Money

-- A new draft on its own job each time, so no other rule can refuse it.
create function pg_temp.raw(n int, status text, subtotal int, tax int, total int) returns text
language sql as $$
  select pg_temp.try(format(
    'insert into jobs.estimates (business_id, job_id, number, version, status, tax_basis_points,
       valid_days, subtotal_cents, tax_cents, total_cents, created_by)
     values (pg_temp.a(), pg_temp.job(%s), %s, 1, %L, 0, 30, %s, %s, %s,
       ''00000000-0000-0000-0000-0000000332a1'')', n, 2000 + n, status, subtotal, tax, total))
$$;
create function pg_temp.raw_line(pos int, unit int, total int) returns text language sql as $$
  select pg_temp.try(format(
    'insert into jobs.estimate_lines (business_id, estimate_id, position, text, quantity, unit_cents, total_cents)
     values (pg_temp.a(), pg_temp.est(10), %s, ''x'', 2, %s, %s)', pos, unit, total))
$$;
select is(
  array[pg_temp.raw(11, 'draft', 100, 0, 100), pg_temp.raw(12, 'draft', 100, 0, 99),
        pg_temp.raw(13, 'draft', -100, 0, -100), pg_temp.raw(14, 'paid', 100, 0, 100),
        pg_temp.raw_line(2, 100, 200), pg_temp.raw_line(3, 100, 199), pg_temp.raw_line(4, -1, -2)],
  array['ok', '23514', '23514', '23514', 'ok', '23514', '23514'],
  'Given a direct table write that skips the API with a wrong total, negative cents or a bad status, when it runs, then the database refuses it'
);

-- Send (frozen)

select is(
  array(select pg_temp.try(stmt) from unnest(array[
    format('update jobs.estimate_lines set text = ''y'' where estimate_id = %L', pg_temp.est(1)),
    format('delete from jobs.estimate_lines where estimate_id = %L', pg_temp.est(1)),
    format('insert into jobs.estimate_lines (business_id, estimate_id, position, text, quantity, unit_cents, total_cents)
            values (pg_temp.a(), %L, 2, ''z'', 1, 1, 1)', pg_temp.est(1)),
    format('update jobs.estimates set tax_basis_points = 0 where id = %L', pg_temp.est(1)),
    format('update jobs.estimates set note = ''y'' where id = %L', pg_temp.est(1)),
    format('update jobs.estimates set valid_days = 1 where id = %L', pg_temp.est(1)),
    format('update jobs.estimates set subtotal_cents = 1, tax_cents = 0, total_cents = 1 where id = %L', pg_temp.est(1))
  ]) stmt),
  array_fill('23514'::text, array[7]),
  'Given a sent estimate, when a direct database write changes its lines, rate, note, valid days or totals, then the trigger refuses it'
);

-- Decide

select pg_temp.decide(1, 'approved') as answer \gset first_
select is(
  array[pg_temp.state(1),
        pg_temp.q(format('select (decided_at = now())::text from jobs.estimates where id = %L', pg_temp.est(1)))],
  array['approved true 9000', 'true'],
  'Given a sent estimate on a job with quoted price 30000, when jobs.decide_estimate approves it, then the estimate is approved with decidedAt now and the job''s quoted_price_cents is its amount before tax (B718), in one transaction'
);
select pg_temp.decide(2, 'declined') as answer \gset
select is(pg_temp.state(2), 'declined true 30000',
  'Given a sent estimate, when it is declined, then it is declined with decidedAt and the job''s quoted price does not change');
select is(
  array[pg_temp.events(1), pg_temp.events(2),
        (select count(*)::text from platform.outbox where name = 'EstimateDecided' and business_id = pg_temp.a())],
  array[jsonb_build_object('estimateId', pg_temp.est(1), 'decision', 'approved')::text,
        jsonb_build_object('estimateId', pg_temp.est(2), 'decision', 'declined')::text, '2'],
  'Given an approve or a decline, when it commits, then one EstimateDecided outbox row with payload {estimateId, decision} is written'
);
select pg_temp.decide(1, 'approved') as answer \gset again_
select is(
  array[(:'again_answer' = :'first_answer')::text, pg_temp.outcome(pg_temp.decide(1, 'declined')), pg_temp.state(1),
        pg_temp.events(1)],
  array['true', 'already_decided', 'approved true 9000',
        jsonb_build_object('estimateId', pg_temp.est(1), 'decision', 'approved')::text],
  'Given an approved estimate, when the same approve comes again, then it answers the same and writes no second event; a decline after it answers already_decided and nothing changes'
);
select is(
  array[pg_temp.outcome(pg_temp.decide(4, 'approved')), pg_temp.outcome(pg_temp.decide(5, 'approved')),
        pg_temp.outcome(pg_temp.decide(10, 'approved')),
        pg_temp.state(4), pg_temp.state(5), pg_temp.state(10),
        pg_temp.events(4) || pg_temp.events(5) || pg_temp.events(10)],
  array['expired', 'replaced', 'not_sent', 'sent false 30000', 'replaced false 30000', 'draft false 30000', ''],
  'Given an expired, replaced or draft estimate, when it is approved, then it answers expired, replaced or not_sent and nothing changes'
);
select is(
  array[pg_temp.outcome(pg_temp.decide(7, 'approved')), pg_temp.outcome(pg_temp.decide(8, 'approved')),
        pg_temp.outcome(pg_temp.decide(9, 'approved')),
        pg_temp.state(7), pg_temp.state(8), pg_temp.state(9),
        pg_temp.events(7) || pg_temp.events(8) || pg_temp.events(9)],
  array['job_closed', 'job_closed', 'job_closed', 'sent false 30000', 'sent false 30000', 'sent false 30000', ''],
  'Given the job is done, canceled or deleted, when its estimate is approved, then it answers job_closed and nothing changes'
);
select is(
  array[pg_temp.outcome(pg_temp.decide(30, 'approved', pg_temp.a())), pg_temp.state(30), pg_temp.events(30)],
  array['not_found', 'sent false 30000', ''],
  'Given an estimate of business B, when decide is called with business A, then it answers not_found'
);

-- One approved version per job

-- Runs stmt as Ann through the API role; the answer's outcome, or the SQLSTATE.
create function pg_temp.as_ann(stmt text) returns text language plpgsql as $$
declare
  result text;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000332a1', 'role', 'authenticated')::text, true);
  set local role jovi_api;
  execute stmt into result;
  reset role;
  return result::jsonb ->> 'outcome';
exception when others then
  reset role;
  return sqlstate;
end
$$;

-- Job 16: version 1 approved, version 2 a draft (made before the approve). Job 17: version 1
-- approved, version 2 sent around the API. Versions 2 are estimates 46 and 47.
do $$
declare
  n int;
begin
  if to_regclass('jobs.estimates') is null then return; end if;
  foreach n in array array[16, 17] loop
    perform pg_temp.seed(n);
    perform pg_temp.mark_sent(n);
    insert into jobs.estimates (id, business_id, job_id, number, version, previous_version_id, status,
                                tax_basis_points, valid_days, subtotal_cents, tax_cents, total_cents, created_by)
    values (pg_temp.est(n + 30), pg_temp.a(), pg_temp.job(n), 1000 + n, 2, pg_temp.est(n), 'draft',
            0, 30, 100, 0, 100, '00000000-0000-0000-0000-0000000332a1');
    insert into jobs.estimate_lines (business_id, estimate_id, position, text, quantity, unit_cents, total_cents)
    values (pg_temp.a(), pg_temp.est(n + 30), 1, 'Cheaper', 1, 100, 100);
  end loop;
end
$$;
select pg_temp.decide(16, 'approved') as answer \gset
select pg_temp.decide(17, 'approved') as answer \gset
select pg_temp.mark_sent(47);
select is(
  array[pg_temp.as_ann(format('select jobs.send_estimate(%L, %L)::text', pg_temp.a(), pg_temp.est(46))),
        pg_temp.as_ann(format('select jobs.edit_estimate(%L, %L, ''{"note": "x"}'')::text', pg_temp.a(), pg_temp.est(46))),
        pg_temp.as_ann(format('select jobs.revise_estimate(%L, %L)::text', pg_temp.a(), pg_temp.est(46))),
        pg_temp.q(format('select status from jobs.estimates where id = %L', pg_temp.est(46))),
        pg_temp.state(16)],
  array['estimate_approved', 'estimate_approved', 'estimate_approved', 'draft', 'approved true 9000'],
  'Given version 1 approved and a version 2 draft, when version 2 is sent, edited or revised, then it answers estimate_approved and nothing changes'
);
select is(
  array[pg_temp.outcome(pg_temp.decide(47, 'approved')), pg_temp.outcome(pg_temp.decide(47, 'declined')),
        pg_temp.q(format('select status from jobs.estimates where id = %L', pg_temp.est(47))),
        pg_temp.state(17), pg_temp.events(47)],
  array['already_decided', 'already_decided', 'sent', 'approved true 9000', ''],
  'Given version 1 approved and a version 2 sent around the API, when version 2 is decided, then it answers already_decided and the quoted price stays version 1''s price'
);

-- Bad lines

create function pg_temp.create_with(lines text) returns text language sql as $$
  select pg_temp.as_ann(format('select jobs.create_estimate(%L, %L, %L)::text', pg_temp.a(), pg_temp.job(18),
                               jsonb_build_object('lines', lines::jsonb)))
$$;
select is(
  array[pg_temp.create_with('{"text": "x"}'),
        pg_temp.create_with('[{"text": "x", "quantity": "two", "unit_cents": 1}]'),
        pg_temp.create_with('[{"text": "x", "quantity": 1.5, "unit_cents": 1}]'),
        pg_temp.create_with('[{"text": "x", "quantity": 1, "unit_cents": 99999999999999999999999}]'),
        pg_temp.create_with('[{"text": "x", "quantity": 1000, "unit_cents": 1}]'),
        pg_temp.create_with('[{"text": "x", "quantity": 1, "unit_cents": -1}]'),
        pg_temp.create_with('[{"quantity": 1, "unit_cents": 1}]'),
        pg_temp.create_with('["x"]'),
        pg_temp.create_with((select jsonb_agg(jsonb_build_object('text', 'x', 'quantity', 1, 'unit_cents', 1))::text
                               from generate_series(1, 51))),
        (select count(*)::text from jobs.estimates where job_id = pg_temp.job(18))],
  array['22023', '22023', '22023', '22023', '22023', '22023', '22023', '22023', '22023', '0'],
  'Given lines that are not a list, hold a bad or out of range quantity or price, lack text or are more than 50, when an estimate is saved, then the database refuses it with 22023 before any sum and saves nothing'
);

-- Erase

select pg_temp.try(format('select jobs.erase_customer_details(%L, %L)', pg_temp.a(),
                          '00000000-0000-0000-0000-0000000332f2')) as answer \gset
select is(
  pg_temp.q(format(
    'select concat_ws('' | '', coalesce(e.note, ''null''), e.total_cents, l.text, l.total_cents)
       from jobs.estimates e join jobs.estimate_lines l on l.estimate_id = e.id where e.id = %L', pg_temp.est(15))),
  'null | 9743 | erased | 9000',
  'Given a customer is erased, when their jobs'' estimates are read, then the note is null, the line text is erased and the amounts stay'
);
select is(
  pg_temp.q(format('select note from jobs.estimates where id = %L', pg_temp.est(3))), 'Side door',
  'Given a customer is erased, when another customer''s estimate is read, then its note stays'
);

select is(
  array[pg_temp.q(format('select text from jobs.estimate_lines where estimate_id = %L', pg_temp.est(3))),
        pg_temp.try(format('update jobs.estimate_lines set text = ''erased'' where estimate_id = %L', pg_temp.est(1)))],
  array['Rekey cylinder', '23514'],
  'Given a customer is erased, when another customer''s estimate lines are read, then their text stays; outside the erase a sent line''s text still cannot change'
);

-- Permissions

create function pg_temp.writes_as(r text) returns text[] language plpgsql as $$
declare
  result text[] := '{}';
  stmt text;
begin
  foreach stmt in array array[
    'update jobs.estimates set note = ''x''', 'delete from jobs.estimates',
    'insert into jobs.estimates (business_id) values (pg_temp.a())',
    'update jobs.estimate_lines set text = ''x''', 'delete from jobs.estimate_lines',
    'insert into jobs.estimate_lines (business_id) values (pg_temp.a())',
    'select jobs.decide_estimate(pg_temp.a(), pg_temp.est(3), ''approved'')']
  loop
    begin
      execute format('set local role %I', r);
      execute stmt;
      reset role;
      result := result || 'ok'::text;
    exception when others then
      reset role;
      result := result || sqlstate;
    end;
  end loop;
  return result;
end
$$;
select is(
  pg_temp.writes_as('authenticated') || pg_temp.writes_as('anon') || pg_temp.writes_as('service_role'),
  array_fill('42501'::text, array[21]),
  'Given roles authenticated, anon and service_role, when they write jobs.estimates or jobs.estimate_lines directly or call jobs.decide_estimate, then they are refused'
);
select is(
  (select array_agg(concat_ws(' ', p.proname,
                              has_function_privilege('jovi_api', p.oid, 'execute'),
                              has_function_privilege('authenticated', p.oid, 'execute'),
                              has_function_privilege('anon', p.oid, 'execute'),
                              has_function_privilege('service_role', p.oid, 'execute')) order by p.proname)
     from pg_proc p
    where p.pronamespace = 'jobs'::regnamespace
      and p.proname in ('create_estimate', 'job_estimate', 'estimate', 'edit_estimate', 'send_estimate',
                        'revise_estimate', 'decide_estimate')),
  array['create_estimate t f f f', 'decide_estimate t f f f', 'edit_estimate t f f f', 'estimate t f f f',
        'job_estimate t f f f', 'revise_estimate t f f f', 'send_estimate t f f f'],
  'Given the estimate functions, when their grants are checked, then only jovi_api may call them'
);

-- Audit

select pg_temp.try(format('update jobs.estimates set note = ''Back door'' where id = %L', pg_temp.est(10))) as answer \gset
select pg_temp.try(format('update jobs.estimate_lines set text = ''Deadbolt'' where estimate_id = %L and position = 1', pg_temp.est(10))) as answer \gset
select is(
  array[
    (select string_agg(distinct after ->> 'note', ',') from audit.log
      where table_name like '%estimates' and row_id in (select pg_temp.est(10))),
    (select string_agg(distinct after ->> 'text', ',') from audit.log
      where table_name like '%estimate_lines' and business_id = pg_temp.a() and action like '%.update')],
  array['changed', 'changed'],
  'Given an estimate change, when it is saved, then audit.log has the row with the note and line text logged as "changed"'
);

-- Columns

select is(
  (select array_agg(column_name::text order by column_name) from information_schema.columns
    where table_schema = 'jobs' and table_name = 'estimate_lines'
      and column_name in ('created_at', 'updated_at', 'deleted_at')),
  array['created_at', 'updated_at'],
  'Given jobs.estimate_lines, when its columns are read, then it has created_at and updated_at and no deleted_at (draft lines are replaced whole, sent lines are frozen)'
);

-- Decided by hand (B385) ----------------------------------------------------------------------------

-- Estimates 20-25 on jobs 20-25 of business A: drafts, except 25 (sent). Job 23's customer is
-- erased below.
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000332f4', '00000000-0000-0000-0000-00000033200a', '+15551115555', 'Hana', '4 Main St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, quoted_price_cents)
  select pg_temp.job(n), pg_temp.a(),
         case when n = 23 then '00000000-0000-0000-0000-0000000332f4' else '00000000-0000-0000-0000-0000000332f1' end::uuid,
         '00000000-0000-0000-0000-0000000332e1', '1 Main St', '00000000-0000-0000-0000-0000000332a1', 30000
    from generate_series(20, 25) n;
select pg_temp.seed(n) from generate_series(20, 25) n;
select pg_temp.mark_sent(25);

-- Ann (the owner) decides estimate n by hand; the outcome, or the SQLSTATE.
create function pg_temp.by_hand(n int, decision text, how text) returns text language sql as $$
  select pg_temp.as_ann(format('select jobs.decide_estimate_by_hand(%L, %L, %L, %L, 9743)::text',
                               pg_temp.a(), pg_temp.est(n), decision, how))
$$;
-- Runs `update jobs.estimates set <changes>` on estimate n; 'ok' or the SQLSTATE.
create function pg_temp.change(n int, changes text) returns text language sql as $$
  select pg_temp.try(format('update jobs.estimates set %s where id = %L', changes, pg_temp.est(n)))
$$;
-- How and by whom estimate n was decided, 'null' for none.
create function pg_temp.decided(n int) returns text language sql as $$
  select pg_temp.q(format(
    'select concat_ws('' '', status, coalesce(decided_how, ''null''), coalesce(decided_by::text, ''null''))
       from jobs.estimates where id = %L', pg_temp.est(n)))
$$;

select pg_temp.by_hand(20, 'approved', 'phone') as by_hand_20 \gset
select pg_temp.decide(20, 'approved') as link_20 \gset
select is(
  array[:'by_hand_20', pg_temp.outcome(:'link_20'),
        (:'link_20' = pg_temp.q(format(
          'select jsonb_build_object(''outcome'', ''decided'', ''estimate_id'', id, ''decision'', ''approved'',
                                     ''decided_at'', decided_at)::text
             from jobs.estimates where id = %L', pg_temp.est(20))))::text,
        pg_temp.outcome(pg_temp.decide(20, 'declined')), pg_temp.state(20), pg_temp.decided(20),
        pg_temp.events(20)],
  array['decided', 'decided', 'true', 'already_decided', 'approved true 9000',
        'approved phone 00000000-0000-0000-0000-0000000332a1',
        jsonb_build_object('estimateId', pg_temp.est(20), 'decision', 'approved')::text],
  'Given an estimate approved by hand, when the email link approves it, then jobs.decide_estimate answers the first decision; when the link declines it, then it answers already_decided'
);

select pg_temp.by_hand(21, 'approved', 'phone') as by_hand_21 \gset
-- Each write keeps the sums right, so only the frozen rule can refuse it.
select is(
  array[:'by_hand_21',
        pg_temp.try(format('update jobs.estimate_lines set text = ''y'' where estimate_id = %L', pg_temp.est(21))),
        pg_temp.try(format('delete from jobs.estimate_lines where estimate_id = %L', pg_temp.est(21))),
        pg_temp.change(21, 'tax_basis_points = 0, tax_cents = 0, total_cents = 9000'),
        pg_temp.change(21, 'note = ''y'''),
        pg_temp.change(21, 'valid_days = 1'),
        pg_temp.change(21, 'subtotal_cents = 0, tax_cents = 0, total_cents = 0'),
        pg_temp.change(21, 'decided_at = now() - interval ''1 day'''),
        pg_temp.change(21, 'decided_how = ''message'''),
        pg_temp.change(21, 'decided_by = ''00000000-0000-0000-0000-0000000332b1''')],
  array['decided'] || array_fill('23514'::text, array[9]),
  'Given a draft approved by hand, when a direct database write changes its lines, rate, note, valid days, total, decided_at, decided_how or decided_by, then the database refuses it'
);

-- The last write is the allowed one, so the refusals before it are about what they changed.
select is(
  array[
    pg_temp.change(22, 'status = ''approved'', decided_at = now(), decided_how = ''phone'''),
    pg_temp.change(22, 'status = ''approved'', decided_at = now(), decided_how = ''email_link'''),
    pg_temp.change(22, 'status = ''approved'', decided_at = now(), decided_how = ''phone'',
                        decided_by = ''00000000-0000-0000-0000-0000000332a1'',
                        subtotal_cents = 0, tax_cents = 0, total_cents = 0'),
    pg_temp.change(22, 'status = ''approved'', decided_at = now(), decided_how = ''phone'',
                        decided_by = ''00000000-0000-0000-0000-0000000332a1'', note = ''y'''),
    pg_temp.change(22, 'status = ''approved'', decided_at = now(), decided_how = ''phone'',
                        decided_by = ''00000000-0000-0000-0000-0000000332a1''')],
  array['23514', '23514', '23514', '23514', 'ok'],
  'Given a draft, when a direct database write moves it to approved with no decided_by, or changes its total or note in the same update, then the database refuses it'
);

select pg_temp.by_hand(23, 'approved', 'in_person') as by_hand_23 \gset
select pg_temp.try(format('select jobs.erase_customer_details(%L, %L)', pg_temp.a(),
                          '00000000-0000-0000-0000-0000000332f4')) as erase_23 \gset
select is(
  array[:'by_hand_23', :'erase_23',
        pg_temp.q(format(
          'select concat_ws('' | '', coalesce(e.note, ''null''), e.total_cents, l.text, l.total_cents, e.sent_at)
             from jobs.estimates e join jobs.estimate_lines l on l.estimate_id = e.id where e.id = %L', pg_temp.est(23))),
        pg_temp.decided(23)],
  array['decided', 'ok', 'null | 9743 | erased | 9000', 'approved in_person 00000000-0000-0000-0000-0000000332a1'],
  'Given a customer is erased, when an estimate decided by hand without a send is read, then its note is null, its line text is erased and the amounts, decidedHow and decidedBy stay'
);

select pg_temp.by_hand(24, 'declined', 'message') as by_hand_24 \gset
select is(
  array[:'by_hand_24',
        (select string_agg(concat_ws(' ', actor_user_id, after ->> 'status', after ->> 'decided_how',
                                     after ->> 'decided_by'), ';')
           from audit.log
          where table_name = 'jobs.estimates' and row_id = pg_temp.est(24) and action like '%.update')],
  array['decided', '00000000-0000-0000-0000-0000000332a1 declined message 00000000-0000-0000-0000-0000000332a1'],
  'Given a decision by hand, when it is saved, then audit.log has the row with the owner as the actor and the new status, decided_how and decided_by'
);

select pg_temp.decide(25, 'approved') as link_25 \gset
select is(
  array[pg_temp.outcome(:'link_25'), pg_temp.decided(25)],
  array['decided', 'approved email_link null'],
  'Given a decision by the email link, when it is saved, then decided_how is email_link and decided_by is null'
);

-- The helper is found by what it does (it alone writes the event), not by its name.
select is(
  array[
    (select string_agg(concat_ws(' ', has_function_privilege('jovi_api', p.oid, 'execute'),
                                 has_function_privilege('authenticated', p.oid, 'execute'),
                                 has_function_privilege('anon', p.oid, 'execute'),
                                 has_function_privilege('service_role', p.oid, 'execute')), ';')
       from pg_proc p
      where p.pronamespace = 'jobs'::regnamespace and p.proname = 'decide_estimate_by_hand'),
    (select string_agg(concat_ws(' ', has_function_privilege('jovi_api', p.oid, 'execute'),
                                 has_function_privilege('authenticated', p.oid, 'execute'),
                                 has_function_privilege('anon', p.oid, 'execute'),
                                 has_function_privilege('service_role', p.oid, 'execute')), ';')
       from pg_proc p
      where p.pronamespace = 'jobs'::regnamespace and p.prosrc like '%''EstimateDecided''%')],
  array['t f f f', 'f f f f'],
  'Given roles authenticated, anon and service_role, when they call jobs.decide_estimate_by_hand, then they are refused; only jovi_api may call it, and the shared write helper is granted to no one'
);

-- Decided as the person saw it (B417) ----------------------------------------------------------------

-- Estimates 40-44 on jobs 40-44 of business A: drafts.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, quoted_price_cents)
  select pg_temp.job(n), pg_temp.a(), '00000000-0000-0000-0000-0000000332f1',
         '00000000-0000-0000-0000-0000000332e1', '1 Main St', '00000000-0000-0000-0000-0000000332a1', 30000
    from generate_series(40, 44) n;
select pg_temp.seed(n) from generate_series(40, 44) n;

-- Saves estimate n at this exact time. No triggers here: set_updated_at would write now().
create function pg_temp.saved_at(n int, at timestamptz) returns void language sql
set session_replication_role = replica as $$
  update jobs.estimates set updated_at = at where id = pg_temp.est(n)
$$;
-- Ann approves estimate n, which she saw with this updatedAt; the outcome, or the SQLSTATE.
create function pg_temp.by_hand_seen(n int, seen_at text) returns text language sql as $$
  select pg_temp.as_ann(format(
    'select jobs.decide_estimate_by_hand(%L, %L, ''approved'', ''phone'', 9743, %L::timestamptz)::text',
    pg_temp.a(), pg_temp.est(n), seen_at))
$$;
select pg_temp.saved_at(n, '2026-12-22T10:00:00.123456Z') from unnest(array[40, 42, 43]) n;
select pg_temp.saved_at(41, '2026-12-22T10:00:00.999999Z');

select pg_temp.by_hand_seen(40, '2026-12-22T10:00:00.123Z') as seen_40 \gset
select pg_temp.by_hand_seen(41, '2026-12-22T10:00:00.999Z') as seen_41 \gset
select is(
  array[:'seen_40', pg_temp.state(40), :'seen_41', pg_temp.state(41)],
  array['decided', 'approved true 9000', 'decided', 'approved true 9000'],
  'Given an estimate saved at 10:00:00.123456, when the owner decides it with updatedAt 10:00:00.123Z, then it is decided; at 10:00:00.999999 with 10:00:00.999Z too (cut, never rounded)'
);

select pg_temp.by_hand_seen(42, '2026-12-22T10:00:00.122Z') as seen_42 \gset
select pg_temp.by_hand_seen(43, '2026-12-22T10:00:00.124Z') as seen_43 \gset
select is(
  array[:'seen_42', pg_temp.state(42), :'seen_43', pg_temp.state(43)],
  array['estimate_changed', 'draft false 30000', 'estimate_changed', 'draft false 30000'],
  'Given an estimate saved at 10:00:00.123456, when it is decided with updatedAt 10:00:00.122Z or 10:00:00.124Z, then the database answers estimate_changed (a later time is refused too)'
);

select is(
  (select array_agg(concat_ws(' ', p.proargtypes::regtype[]::text,
                              has_function_privilege('jovi_api', p.oid, 'execute'),
                              has_function_privilege('authenticated', p.oid, 'execute'),
                              has_function_privilege('anon', p.oid, 'execute'),
                              has_function_privilege('service_role', p.oid, 'execute')))
     from pg_proc p
    where p.pronamespace = 'jobs'::regnamespace and p.proname = 'decide_estimate_by_hand'),
  array['[0:5]={uuid,uuid,text,text,bigint,"timestamp with time zone"} t f f f'],
  'Given roles authenticated, anon and service_role, when they call the new jobs.decide_estimate_by_hand, then they are refused; only jovi_api may call it, and only one version of the function exists'
);

select pg_temp.by_hand(44, 'approved', 'phone') as by_hand_44 \gset
select is(
  array[:'by_hand_44', pg_temp.state(44), pg_temp.decided(44)],
  array['decided', 'approved true 9000', 'approved phone 00000000-0000-0000-0000-0000000332a1'],
  'Given the API version from before this change, when it calls jobs.decide_estimate_by_hand with five arguments, then the decision is saved as before'
);

-- Edited and sent as the person saw it (B486) -------------------------------------------------------

-- Estimates 50-54 on jobs 50-54 of business A: drafts for a customer with an email, so a send can work.
insert into customers.customers (id, business_id, phone, name, last_address, job_count, email) values
  ('00000000-0000-0000-0000-0000000332f5', '00000000-0000-0000-0000-00000033200a', '+15551116666', 'Ivy', '5 Main St', 1,
   'ivy@example.com');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, quoted_price_cents)
  select pg_temp.job(n), pg_temp.a(), '00000000-0000-0000-0000-0000000332f5',
         '00000000-0000-0000-0000-0000000332e1', '1 Main St', '00000000-0000-0000-0000-0000000332a1', 30000
    from generate_series(50, 54) n;
select pg_temp.seed(n) from generate_series(50, 54) n;
select pg_temp.saved_at(n, '2026-12-22T10:00:00.123456Z') from unnest(array[50, 51, 52]) n;

-- Ann edits the note of, or sends, estimate n, which she saw with this updatedAt; the outcome, or
-- the SQLSTATE.
create function pg_temp.edit_seen(n int, seen_at text) returns text language sql as $$
  select pg_temp.as_ann(format(
    'select jobs.edit_estimate(%L, %L, ''{"note": "Edited"}'', %L::timestamptz)::text',
    pg_temp.a(), pg_temp.est(n), seen_at))
$$;
create function pg_temp.send_seen(n int, seen_at text) returns text language sql as $$
  select pg_temp.as_ann(format('select jobs.send_estimate(%L, %L, %L::timestamptz)::text',
                               pg_temp.a(), pg_temp.est(n), seen_at))
$$;
create function pg_temp.status_and_note(n int) returns text language sql as $$
  select pg_temp.q(format('select concat_ws('' '', status, note) from jobs.estimates where id = %L',
                          pg_temp.est(n)))
$$;

select pg_temp.edit_seen(50, '2026-12-22T10:00:00.123Z') as edit_50 \gset
select pg_temp.send_seen(51, '2026-12-22T10:00:00.123Z') as send_51 \gset
select is(
  array[:'edit_50', pg_temp.status_and_note(50), :'send_51', pg_temp.status_and_note(51)],
  array['edited', 'draft Edited', 'sent', 'sent Side door'],
  'Given an estimate saved at 10:00:00.123456, when it is edited or sent with updatedAt 10:00:00.123Z, then it is saved'
);

select pg_temp.edit_seen(52, '2026-12-22T10:00:00.122Z') as edit_older \gset
select pg_temp.edit_seen(52, '2026-12-22T10:00:00.124Z') as edit_later \gset
select pg_temp.send_seen(52, '2026-12-22T10:00:00.122Z') as send_older \gset
select pg_temp.send_seen(52, '2026-12-22T10:00:00.124Z') as send_later \gset
select is(
  array[:'edit_older', :'edit_later', :'send_older', :'send_later', pg_temp.status_and_note(52)],
  array['estimate_changed', 'estimate_changed', 'estimate_changed', 'estimate_changed', 'draft Side door'],
  'Given an estimate saved at 10:00:00.123456, when it is edited or sent with updatedAt 10:00:00.122Z or 10:00:00.124Z, then the database answers estimate_changed'
);

select is(
  (select array_agg(concat_ws(' ', p.proname, p.proargtypes::regtype[]::text,
                              has_function_privilege('jovi_api', p.oid, 'execute'),
                              has_function_privilege('authenticated', p.oid, 'execute'),
                              has_function_privilege('anon', p.oid, 'execute'),
                              has_function_privilege('service_role', p.oid, 'execute'))
                    order by p.proname, p.pronargs)
     from pg_proc p
    where p.pronamespace = 'jobs'::regnamespace and p.proname in ('edit_estimate', 'send_estimate')),
  array['edit_estimate [0:3]={uuid,uuid,jsonb,"timestamp with time zone"} t f f f',
        'send_estimate [0:2]={uuid,uuid,"timestamp with time zone"} t f f f'],
  'Given roles authenticated, anon and service_role, when they call the new jobs.edit_estimate or jobs.send_estimate, then they are refused; only jovi_api may call them, and only one version of each exists'
);

select pg_temp.as_ann(format('select jobs.edit_estimate(%L, %L, ''{"note": "Edited"}'')::text',
                             pg_temp.a(), pg_temp.est(53))) as edit_53 \gset
select pg_temp.as_ann(format('select jobs.send_estimate(%L, %L)::text',
                             pg_temp.a(), pg_temp.est(54))) as send_54 \gset
select is(
  array[:'edit_53', pg_temp.status_and_note(53), :'send_54', pg_temp.status_and_note(54)],
  array['edited', 'draft Edited', 'sent', 'sent Side door'],
  'Given the API version from before this change, when it calls jobs.edit_estimate with three arguments or jobs.send_estimate with two, then it saves as before'
);

select * from finish();
rollback;
