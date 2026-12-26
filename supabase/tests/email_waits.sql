-- B525 acceptance in the database: the wait of an estimate or invoice email, who may save it, who sees
-- it, and what a resend does with it. The routes and the queue are in estimate.page.db.test.ts and
-- invoice-files.db.test.ts (apps/api).
-- Spec: agent-os/specs/2026-12-25-1901-email-waits-for-tomorrow
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

-- Fixtures

-- Short ids: u('a', '1') a user, 'b' business, 'c' customer, 'd' job type, 'e' job, 'f' role,
-- 'q' estimate, 'i' invoice. Scenario n has its own customer, job, estimate and invoice n.
create function pg_temp.u(kind text, n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8525-' || rpad(to_hex(ascii(kind)), 4, '0') || lpad(n, 8, '0'))::uuid
$$;

-- Lock Pros (1): Olive (1) owns it, Ann (2) is a tech. Bob (5) owns Bob Locks (2).
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n), '+1555525000' || n, now() from unnest(array['1', '2', '5']) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555525000' || n, nm
    from unnest(array['1', '2', '5'], array['Olive', 'Ann', 'Bob']) as t(n, nm);
insert into identity.businesses (id, name, phone, time_zone, address_street, address_city,
                                 address_region, address_postal_code, address_country)
  select pg_temp.u('b', n), nm, '+1555525009' || n, 'America/Chicago', '9 Oak St', 'Austin', 'TX', '78701', 'US'
    from unnest(array['1', '2'], array['Lock Pros', 'Bob Locks']) as t(n, nm);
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
  select pg_temp.u('b', b), pg_temp.u('a', who), pg_temp.u('f', r)
    from (values ('1', '1', '11'), ('1', '2', '12'), ('2', '5', '21')) v(b, who, r);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.u('d', '1'), pg_temp.u('b', '1'), 'rekey', 'Rekey', 'key', 60);

grant usage on schema extensions to jovi_api, authenticated, anon, service_role;

-- A query's answer run as the API for `person` (null: no caller, as the queue worker), or
-- {sqlstate} when it fails (a missing function too), so one red line does not stop the plan.
create function pg_temp.api(person text, statement text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  perform set_config('request.jwt.claims',
    case when person is null then ''
         else json_build_object('sub', pg_temp.u('a', person), 'role', 'authenticated')::text end, true);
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
create function pg_temp.outcome(answer jsonb) returns text language sql as $$
  select coalesce(answer ->> 'outcome', answer ->> 'sqlstate')
$$;

-- `paper` is 'estimate' or 'invoice' from here on.
create function pg_temp.paper_id(paper text, n text) returns uuid language sql as $$
  select pg_temp.u(case paper when 'estimate' then 'q' else 'i' end, n)
$$;
-- One function of a paper for a person, as the API runs it: 'read', 'send' or 'resend'.
create function pg_temp.ask(person text, what text, paper text, n text, business text default '1') returns jsonb
language sql as $$
  select pg_temp.api(person, format('select %s.%I(%L, %L%s)',
    case paper when 'estimate' then 'jobs' else 'documents' end,
    case what when 'read' then paper else what || '_' || paper end,
    pg_temp.u('b', business), pg_temp.paper_id(paper, n),
    -- No payment method: it goes out unpaid.
    case when what = 'send' and paper = 'invoice' then ', null::text' end))
$$;
create function pg_temp.saved(paper text, n text) returns jsonb language sql as $$
  select to_jsonb(e) from jobs.estimates e where paper = 'estimate' and e.id = pg_temp.u('q', n)
  union all
  select to_jsonb(i) from documents.invoices i where paper = 'invoice' and i.id = pg_temp.u('i', n)
$$;
create function pg_temp.newest(paper text, n text) returns uuid language sql as $$
  select (pg_temp.saved(paper, n) ->> 'last_email_id')::uuid
$$;
-- How many emails were asked for.
create function pg_temp.queued(paper text, n text) returns int language sql as $$
  select (select count(*) from platform.outbox o
           where o.name = 'EstimateSent' and o.payload ->> 'estimateId' = pg_temp.paper_id(paper, n)::text)::int
       + (select count(*) from platform.queue q
           where q.kind = 'documents.email_invoice' and q.payload ->> 'invoiceId' = pg_temp.paper_id(paper, n)::text)::int
$$;

-- The API holds an email back until `hours` from now. Answers the outcome.
create function pg_temp.hold(paper text, n text, email uuid, hours numeric default 5, business text default '1',
                             person text default null) returns text language sql as $$
  select pg_temp.outcome(pg_temp.api(person, format('select %s.hold_%s_email(%L, %L, %L, %L::timestamptz)',
    case paper when 'estimate' then 'messaging' else 'documents' end, paper,
    pg_temp.u('b', business), pg_temp.paper_id(paper, n), email, now() + hours * interval '1 hour')))
$$;
-- 'waits' until 5 hours from now, 'null', or 'no key' while there is no such column or answer.
create function pg_temp.wait_in(one jsonb) returns text language sql as $$
  select case when one is null or not one ? 'email_waits_until' then 'no key'
              when one ->> 'email_waits_until' is null then 'null'
              when (one ->> 'email_waits_until')::timestamptz = now() + interval '5 hours' then 'waits'
              else 'other' end
$$;
create function pg_temp.reads(person text, paper text, n text) returns text language sql as $$
  select pg_temp.wait_in(pg_temp.ask(person, 'read', paper, n) -> paper)
$$;
create function pg_temp.on_row(paper text, n text) returns text language sql as $$
  select pg_temp.wait_in(pg_temp.saved(paper, n))
$$;
-- Writes columns past the triggers, as if time had passed. 'ok', or its SQLSTATE.
create function pg_temp.set_past(paper text, n text, changes text) returns text language plpgsql as $$
begin
  perform set_config('session_replication_role', 'replica', true);
  execute format('update %s set %s where id = %L',
                 case paper when 'estimate' then 'jobs.estimates' else 'documents.invoices' end,
                 changes, pg_temp.paper_id(paper, n));
  perform set_config('session_replication_role', 'origin', true);
  return 'ok';
exception when others then
  perform set_config('session_replication_role', 'origin', true);
  return sqlstate;
end
$$;

create function pg_temp.customer(n text) returns void language sql as $$
  insert into customers.customers (id, business_id, phone, name, email, last_address, job_count)
  values (pg_temp.u('c', n), pg_temp.u('b', '1'), '+1555526' || lpad(n, 4, '0'), 'Carla Secret',
          'carla' || n || '@example.com', '77 Hidden St', 1)
$$;
-- Drafts of $90.00 for job n, sent by `sender`: each has one email asked for.
create function pg_temp.papers(n text, sender text) returns void language plpgsql as $$
begin
  insert into jobs.estimates (id, business_id, job_id, number, version, status, tax_basis_points, valid_days,
                              subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.u('q', n), pg_temp.u('b', '1'), pg_temp.u('e', n), 1000 + n::int, 1, 'draft', 0, 30,
          9000, 0, 9000, pg_temp.u('a', '1'));
  insert into jobs.estimate_lines (business_id, estimate_id, position, text, quantity, unit_cents, total_cents)
  values (pg_temp.u('b', '1'), pg_temp.u('q', n), 1, 'Rekey cylinder', 2, 4500, 9000);
  insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points,
                                  subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.u('i', n), pg_temp.u('b', '1'), pg_temp.u('e', n), 1000 + n::int, 1, 'draft', 0,
          9000, 0, 9000, pg_temp.u('a', '1'));
  insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity, unit_cents, total_cents)
  values (pg_temp.u('b', '1'), pg_temp.u('i', n), 1, 'Rekey cylinder', 2, 4500, 9000);
  if pg_temp.outcome(pg_temp.ask(sender, 'send', 'estimate', n)) is distinct from 'sent'
     or pg_temp.outcome(pg_temp.ask(sender, 'send', 'invoice', n)) is distinct from 'sent' then
    raise exception 'fixture: the papers of job % were not sent', n;
  end if;
end
$$;
-- Scenario n: Ann holds the job, and Olive sent its estimate and its invoice.
create function pg_temp.scenario(n text) returns void language plpgsql as $$
begin
  perform pg_temp.customer(n);
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
  values (pg_temp.u('e', n), pg_temp.u('b', '1'), pg_temp.u('c', n), pg_temp.u('d', '1'),
          '77 Hidden St', pg_temp.u('a', '1'), 'accepted', pg_temp.u('a', '2'));
  perform pg_temp.papers(n, '1');
end
$$;
create function pg_temp.hold_newest(paper text, n text) returns text language sql as $$
  select pg_temp.hold(paper, n, pg_temp.newest(paper, n))
$$;
create temp table papers (paper text);
insert into papers values ('estimate'), ('invoice');

-- The mark -----------------------------------------------------------------------------------------

select pg_temp.scenario('1');
create temp table quietly as
  select paper, pg_temp.set_past(paper, '1', 'updated_at = now() - interval ''1 hour''') as past, null::text as held,
         null::text as on_row, null::text as after_hold, null::text as cleared, null::text as after_clear
    from papers;
create function pg_temp.touched(paper text, n text) returns text language sql as $$
  select case (pg_temp.saved(paper, n) ->> 'updated_at')::timestamptz
           when now() - interval '1 hour' then 'kept' else 'moved' end
$$;
update quietly set held = pg_temp.hold_newest(paper, '1');
update quietly set on_row = pg_temp.on_row(paper, '1'), after_hold = pg_temp.touched(paper, '1');
-- The next try of an estimate clears it; an invoice's clears once it went out.
update quietly set cleared = case paper
  when 'estimate' then pg_temp.outcome(pg_temp.api(null, format('select messaging.estimate_email(%L, %L, %L)',
    pg_temp.u('b', '1'), pg_temp.u('q', '1'), pg_temp.newest('estimate', '1'))))
  else pg_temp.outcome(pg_temp.api(null, format('select documents.settle_invoice_email(%L, %L, %L, false)',
    pg_temp.u('b', '1'), pg_temp.u('i', '1'), pg_temp.newest('invoice', '1')))) end;
update quietly set after_clear = pg_temp.on_row(paper, '1') || ' ' || pg_temp.touched(paper, '1');
select is(
  (select array_agg(concat_ws(' ', paper, past, held, on_row, after_hold, after_clear) order by paper) from quietly),
  array['estimate ok held waits kept null kept', 'invoice ok held waits kept null kept'],
  'Given only the mark changes, then `updatedAt` stays'
);

select pg_temp.scenario('2');
create temp table passed as
  select paper, pg_temp.hold_newest(paper, '2') as held, null::text as before, null::text as past, null::text as after
    from papers;
update passed set before = pg_temp.reads('1', paper, '2');
update passed set past = pg_temp.set_past(paper, '2', 'email_waits_until = now() - interval ''1 minute''');
update passed set after = pg_temp.reads('1', paper, '2');
select is(
  (select array_agg(concat_ws(' ', held, before, past, after)) from passed),
  array_fill('held waits ok null'::text, array[2]),
  'Given a saved wait whose time has passed, when the estimate or invoice is read, then `emailWaitsUntil` is null'
);

-- An estimate is resent only with a reason: its customer's email changed. An invoice always is.
select pg_temp.scenario('3');
create temp table older as
  select paper, pg_temp.newest(paper, '3') as email, null::text as first, null::text as own, null::text as second
    from papers;
update customers.customers set email = 'new3@example.com' where id = pg_temp.u('c', '3');
create temp table resent as select pg_temp.ask('1', 'resend', paper, '3') from papers;
update older set first = pg_temp.hold(paper, '3', email) || ' ' || pg_temp.on_row(paper, '3');
update older set own = pg_temp.hold_newest(paper, '3');
update older set second = pg_temp.hold(paper, '3', email, 9) || ' ' || pg_temp.on_row(paper, '3');
select is(
  (select array_agg(concat_ws(' ', first, own, second)) from older),
  array_fill('unchanged null held unchanged waits'::text, array[2]),
  'Given an older email, when it is held back, then the newest one''s mark does not change'
);

-- shape.md, "The mark": never together with a failure.
select pg_temp.scenario('4');
create temp table failed as
  select paper, pg_temp.hold_newest(paper, '4') as held,
         null::text as settled, null::text as again
    from papers;
update failed set settled = pg_temp.outcome(pg_temp.api(null, format('select %s.settle_%s_email(%L, %L, %L, true)',
  case paper when 'estimate' then 'messaging' else 'documents' end, paper,
  pg_temp.u('b', '1'), pg_temp.paper_id(paper, '4'), pg_temp.newest(paper, '4'))));
update failed set settled = settled || ' ' || pg_temp.on_row(paper, '4');
update failed set again = pg_temp.hold_newest(paper, '4') || ' ' || pg_temp.on_row(paper, '4');
select is(
  (select array_agg(concat_ws(' ', held, settled, again)) from failed),
  array_fill('held failed null unchanged null'::text, array[2]),
  'Given a waiting email that failed for good, when it is held again, then the failure stays alone'
);

-- 5 approved, 6 declined, 7 replaced, 8 expired, 9 canceled job, 10 done job.
select pg_temp.scenario(n::text) from generate_series(5, 10) n;
create temp table ended as
  select n::text as n, pg_temp.hold_newest('estimate', n::text) as held, null::text as before
    from generate_series(5, 10) n;
update ended set before = pg_temp.reads('1', 'estimate', n);
create temp table decided as
  select pg_temp.outcome(pg_temp.api('1', format('select jobs.decide_estimate_by_hand(%L, %L, %L, ''phone'', 9000)',
           pg_temp.u('b', '1'), pg_temp.u('q', n), decision))) as outcome
    from (values ('5', 'approved'), ('6', 'declined')) v(n, decision);
update jobs.estimates set status = 'replaced' where id = pg_temp.u('q', '7');
-- Into a table: a printed 'ok' would count as a test.
insert into decided select pg_temp.set_past('estimate', '8',
  'sent_at = sent_at - interval ''40 days'', valid_until = valid_until - interval ''40 days''');
update jobs.jobs set status = 'canceled' where id = pg_temp.u('e', '9');
update jobs.jobs set status = 'on_the_way' where id = pg_temp.u('e', '10');
update jobs.jobs set status = 'arrived' where id = pg_temp.u('e', '10');
update jobs.jobs set status = 'done' where id = pg_temp.u('e', '10');
select is(
  (select array_agg(concat_ws(' ', n, held, before, pg_temp.reads('1', 'estimate', n)) order by n::int) from ended)
    || (select array_agg(outcome) from decided),
  (select array_agg(n || ' held waits null' order by n) from generate_series(5, 10) n) || array['decided', 'decided', 'ok'],
  'Given a waiting estimate, when it is decided, replaced or expired, or its job closed, then `emailWaitsUntil` is null'
);

-- 11 replaced, 12 erased.
select pg_temp.scenario('11'), pg_temp.scenario('12');
create temp table gone as
  select n, pg_temp.hold_newest('invoice', n) as held, null::text as before from unnest(array['11', '12']) n;
update gone set before = pg_temp.reads('1', 'invoice', n);
update documents.invoices set status = 'replaced' where id = pg_temp.u('i', '11');
update jobs.jobs set status = 'canceled' where id = pg_temp.u('e', '12');
create temp table erased as
  select pg_temp.outcome(pg_temp.api('1', format('select customers.erase(%L, %L)',
                                                 pg_temp.u('b', '1'), pg_temp.u('c', '12')))) as outcome;
select is(
  (select array_agg(concat_ws(' ', n, held, before, pg_temp.reads('1', 'invoice', n)) order by n) from gone)
    || (select outcome from erased),
  array['11 held waits null', '12 held waits null', 'erased'],
  'Given a waiting invoice, when it is replaced or its customer erased, then `emailWaitsUntil` is null'
);

-- Resend -------------------------------------------------------------------------------------------

select pg_temp.scenario('13');
create temp table removed as select pg_temp.hold_newest('estimate', '13') as held, null::text as before;
update removed set before = pg_temp.reads('1', 'estimate', '13');
update customers.customers set email = null where id = pg_temp.u('c', '13');
select is(
  (select array[held, before, pg_temp.reads('1', 'estimate', '13'),
                pg_temp.ask('1', 'read', 'estimate', '13') -> 'estimate' ->> 'email_changed'] from removed),
  array['held', 'waits', 'null', 'true'],
  'Given a waiting estimate whose customer''s email was removed, when it is read, then `emailWaitsUntil` is null and `emailChanged` is true'
);

select pg_temp.scenario('14');
create temp table not_sent_yet as
  select pg_temp.hold_newest('invoice', '14') as held,
         null::text as past, null::text as resent;
update not_sent_yet set past = pg_temp.set_past('invoice', '14', 'email_waits_until = now() - interval ''1 minute''');
update not_sent_yet set resent = pg_temp.outcome(pg_temp.ask('1', 'resend', 'invoice', '14'));
select is(
  (select array[held, past, resent, pg_temp.queued('invoice', '14')::text] from not_sent_yet),
  array['held', 'ok', 'resent', '1'],
  'Given a waiting invoice whose time has passed but which is not sent yet, when Resend is asked, then nothing is queued'
);

-- 20: marked paid by a write that began just before the resend but was saved after it.
select pg_temp.scenario('20');
create temp table paid_overlap as
  select pg_temp.hold_newest('invoice', '20') as held, null::text as past, null::text as resent;
update paid_overlap set past = pg_temp.set_past('invoice', '20',
  'status = ''paid'', paid_at = email_asked_at - interval ''1 second'', payment_method = ''cash'', '
  || 'paid_by = created_by');
update paid_overlap set resent = pg_temp.outcome(pg_temp.ask('1', 'resend', 'invoice', '20'));
select is(
  (select array[held, past, resent, pg_temp.queued('invoice', '20')::text,
                (select q.payload ->> 'paid' from platform.queue q
                  where q.payload ->> 'emailId' = pg_temp.newest('invoice', '20')::text)] from paid_overlap),
  array['held', 'ok', 'resent', '2', 'true'],
  'Given a waiting unpaid email of an invoice marked paid while it was asked for, when Resend is asked, then a paid one takes its place'
);

select pg_temp.scenario('21');
create temp table lost as
  select pg_temp.hold_newest('invoice', '21') as held, pg_temp.newest('invoice', '21') as email, null::text as resent;
delete from platform.queue q where q.payload ->> 'emailId' = (select email::text from lost);
update lost set resent = pg_temp.outcome(pg_temp.ask('1', 'resend', 'invoice', '21'));
select is(
  (select array[held, resent, pg_temp.queued('invoice', '21')::text, pg_temp.on_row('invoice', '21')] from lost),
  array['held', 'resent', '1', 'null'],
  'Given a waiting invoice whose email is no longer in the queue, when Resend is asked, then a new one is queued'
);

-- Permissions --------------------------------------------------------------------------------------

-- Ann adds job 15 herself. Its estimate is in estimate.page.db.test.ts, with the send's own answer.
select pg_temp.customer('15');
create temp table added as
  select pg_temp.outcome(pg_temp.api('2', format(
    'select jobs.add_own_job(new_id => %L, business => %L, customer_phone => %L, customer_name => %L,
       customer_email => %L, job_address => %L, job_type => %L, scheduled => null, quoted_cents => null,
       job_notes => null, fields => ''{}'', allow_open_job => true, place => null)',
    pg_temp.u('e', '15'), pg_temp.u('b', '1'), '+15555260015', 'Typed', 'typed@example.com', '1 Typed St',
    pg_temp.u('d', '1')))) as job, null::text as held;
select pg_temp.papers('15', '2');
update added set held = pg_temp.hold_newest('invoice', '15');
select is(
  (select array[job, held, pg_temp.reads('2', 'invoice', '15'),
                pg_temp.wait_in(pg_temp.ask('2', 'resend', 'invoice', '15') -> 'invoice'),
                pg_temp.reads('1', 'invoice', '15')] from added),
  array['created', 'held', 'null', 'null', 'waits'],
  'Given the tech who added the job, when they read or resend its invoice, then `emailWaitsUntil` is null, and the owner reads it'
);

select pg_temp.scenario('16');
create temp table waiting as select paper, pg_temp.hold_newest(paper, '16') as held from papers;
select is(
  (select array_agg(held || ' ' || pg_temp.reads('2', paper, '16')) from waiting),
  array_fill('held waits'::text, array[2]),
  'Given another tech on their own job, when they read its estimate or invoice, then they see `emailWaitsUntil`'
);

select is(
  (select array_agg(concat_ws(' ', pg_temp.reads('1', paper, '16'),
                              pg_temp.outcome(pg_temp.ask('5', what, paper, '16', b)), pg_temp.queued(paper, '16')))
     from papers, unnest(array['read', 'resend']) what, unnest(array['1', '2']) b),
  array_fill('waits not_found 1'::text, array[8]),
  'Given an owner of business B, when they read or resend A''s waiting estimate or invoice, then 404 and nothing is queued'
);

create function pg_temp.may(function_name text) returns text language sql as $$
  select case when to_regprocedure(function_name) is null then 'missing' else coalesce((
    select string_agg(r, ',' order by r) from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r
     where has_function_privilege(r, to_regprocedure(function_name), 'execute')), 'nobody') end
$$;
-- A missing function would answer 42883, no right 42501: the grants tell the two refusals apart.
select is(
  (select array_agg(pg_temp.hold(paper, '16', pg_temp.newest(paper, '16'), 5, '1', '1')) from papers)
  || array[pg_temp.may('documents.hold_invoice_email(uuid,uuid,uuid,timestamptz)'),
           pg_temp.may('messaging.hold_estimate_email(uuid,uuid,uuid,timestamptz)'),
           pg_temp.may('jobs.hold_estimate_email(uuid,uuid,uuid,timestamptz)')],
  array['42501', '42501', 'jovi_api', 'jovi_api', 'nobody'],
  'Given a signed-in caller, when they call `documents.hold_invoice_email` or `messaging.hold_estimate_email`, then 42501; `jobs.hold_estimate_email` is granted to no one'
);

select pg_temp.scenario('17');
create temp table wrong_business as
  select paper, pg_temp.hold(paper, '17', pg_temp.newest(paper, '17'), 5, '2') as held, null::text as on_row
    from papers;
update wrong_business set on_row = pg_temp.on_row(paper, '17');
select is(
  (select array_agg(concat_ws(' ', held, on_row, pg_temp.hold_newest(paper, '17'))) from wrong_business),
  array_fill('unchanged null held'::text, array[2]),
  'Given business B''s id with A''s invoice or estimate, when an email is held, then nothing changes'
);

select pg_temp.scenario('18');
create temp table too_far as
  select paper, pg_temp.hold(paper, '18', pg_temp.newest(paper, '18'), 25.01) as held, null::text as on_row
    from papers;
update too_far set on_row = pg_temp.on_row(paper, '18');
select is(
  (select array_agg(concat_ws(' ', held, on_row, pg_temp.hold(paper, '18', pg_temp.newest(paper, '18'), 25)))
     from too_far),
  array_fill('22023 null held'::text, array[2]),
  'Given a time more than 25 hours ahead, when an email is held, then it is refused'
);

-- Deploy -------------------------------------------------------------------------------------------

-- Two emails of invoice 19: the older one is skipped, but a call that names none never is.
select pg_temp.scenario('19');
create temp table two_emails as select pg_temp.newest('invoice', '19') as older;
select pg_temp.ask('1', 'resend', 'invoice', '19');
create function pg_temp.to_email(more text) returns text language sql as $$
  select concat_ws(' ', pg_temp.outcome(a), a -> 'invoice' ->> 'number', coalesce(a -> 'invoice' ->> 'newer_email', 'false'))
    from pg_temp.api(null, format('select documents.invoice_to_email(%L, %L%s)',
                                  pg_temp.u('b', '1'), pg_temp.u('i', '19'), more)) a
$$;
select is(
  (select array[pg_temp.to_email(''), pg_temp.to_email(format(', %L', pg_temp.newest('invoice', '19'))),
                pg_temp.to_email(format(', %L', older))] from two_emails),
  array['ready 1019 false', 'ready 1019 false', 'ready 1019 true'],
  'Given the API before this, when it calls `documents.invoice_to_email` without an email id, then it answers as before'
);

-- The paid mark (B693) -----------------------------------------------------------------------------
-- Spec: agent-os/specs/2026-12-26-0430-invoice-waits-paid. The queue is in invoice-files.db.test.ts.

select is(
  array[pg_temp.may('documents.swap_held_email(uuid,uuid,uuid)'),
        pg_temp.may('documents.email_paid_mark(documents.invoices)')],
  array['nobody', 'nobody'],
  'Given a signed-in caller or the API''s role, when they call `documents.swap_held_email` or `documents.email_paid_mark`, then they may not: both are granted to no one'
);

select pg_temp.scenario('22');
create temp table swapped as
  select pg_temp.hold_newest('invoice', '22') as held, pg_temp.newest('invoice', '22') as email,
         null::text as paid, null::text as by_b, null::text as by_a;
update swapped set paid = pg_temp.outcome(pg_temp.api('1', format(
  'select documents.pay_invoice(%L, %L, ''cash'')', pg_temp.u('b', '1'), pg_temp.u('i', '22'))));
-- Its turn has come: the worker claimed it.
update platform.queue q set tries = 1 where q.payload ->> 'emailId' = (select email::text from swapped);
create function pg_temp.turn(business text) returns text language sql as $$
  select concat_ws(' ', pg_temp.outcome(a), coalesce(a -> 'invoice' ->> 'newer_email', a ->> 'reason'))
    from pg_temp.api(null, format('select documents.invoice_to_email(%L, %L, %L)',
           pg_temp.u('b', business), pg_temp.u('i', '22'), (select email from swapped))) a
$$;
update swapped set by_b = pg_temp.turn('2');
update swapped set by_b = by_b || ' ' || pg_temp.queued('invoice', '22');
update swapped set by_a = pg_temp.turn('1');
update swapped set by_a = by_a || ' ' || pg_temp.queued('invoice', '22');
select is(
  (select array[held, paid, by_b, by_a] from swapped),
  array['held', 'paid', 'skipped not_found 1', 'ready true 2'],
  'Given business B''s id with A''s waiting invoice, when it is read to email, then nothing is swapped'
);

select * from finish();
rollback;
