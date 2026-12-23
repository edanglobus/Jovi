-- B532 acceptance in the database: the two marks on a sent estimate (its email failed for good, or went
-- to an old address), the owner's notice, the resend and who sees what. The listener is in
-- apps/api/src/modules/messaging/application/estimate-email.test.ts, the routes in
-- estimate.page.db.test.ts and estimates.routes.db.test.ts.
-- Spec: agent-os/specs/2026-12-23-2155-estimate-email-failed
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);
set local jobs.emails_estimates = 'on';

-- Fixtures

-- Short ids: u('a', '1') a user, 'b' business, 'c' customer, 'd' job type, 'e' job, 'f' role,
-- 'q' estimate. Scenario n has its own customer, job and estimate n.
create function pg_temp.u(kind text, n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8532-' || rpad(to_hex(ascii(kind)), 4, '0') || lpad(n, 8, '0'))::uuid
$$;

-- Lock Pros (1): Olive (1) owns it, Mia (4) sees every job, Ann (2) and Dan (3) are techs.
-- Bob (5) owns Bob Locks (2).
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n::text), '+1555531000' || n, now() from generate_series(1, 5) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555531000' || n, nm
    from unnest(array['1', '2', '3', '4', '5'], array['Olive', 'Ann', 'Dan', 'Mia', 'Bob']) as t(n, nm);
insert into identity.businesses (id, name, phone, time_zone, address_street, address_city,
                                 address_region, address_postal_code, address_country)
  select pg_temp.u('b', n), nm, '+1555531009' || n, 'America/Chicago', '9 Oak St', 'Austin', 'TX', '78701', 'US'
    from unnest(array['1', '2'], array['Lock Pros', 'Bob Locks']) as t(n, nm);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('f', '11'), pg_temp.u('b', '1'), 'owner', 'Owner'),
  (pg_temp.u('f', '12'), pg_temp.u('b', '1'), 'technician', 'Technician'),
  (pg_temp.u('f', '13'), pg_temp.u('b', '1'), 'office', 'Office'),
  (pg_temp.u('f', '21'), pg_temp.u('b', '2'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.u('b', b), pg_temp.u('f', b || '1'), key
    from unnest(array['1', '2']) b, identity.permissions
  union all
  select pg_temp.u('b', '1'), pg_temp.u('f', '12'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'job.add_own']) k
  union all
  select pg_temp.u('b', '1'), pg_temp.u('f', '13'), 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.u('b', b), pg_temp.u('a', who), pg_temp.u('f', r)
    from (values ('1', '1', '11'), ('1', '2', '12'), ('1', '3', '12'), ('1', '4', '13'),
                 ('2', '5', '21')) v(b, who, r);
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
-- 'ok' when the statement runs as the database owner, else its SQLSTATE.
create function pg_temp.run(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;
create function pg_temp.outcome(answer jsonb) returns text language sql as $$
  select coalesce(answer ->> 'outcome', answer ->> 'sqlstate')
$$;

create function pg_temp.customer(n text, email text default null) returns void language sql as $$
  insert into customers.customers (id, business_id, phone, name, email, last_address, job_count)
  values (pg_temp.u('c', n), pg_temp.u('b', '1'), '+1555532' || lpad(n, 4, '0'), 'Carla Secret',
          coalesce(customer.email, 'carla' || n || '@example.com'), '77 Hidden St', 1)
$$;
-- A draft estimate of job n: $90.00, no tax.
create function pg_temp.draft(n text) returns void language sql as $$
  insert into jobs.estimates (id, business_id, job_id, number, version, status, tax_basis_points, valid_days,
                              subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.u('q', n), pg_temp.u('b', '1'), pg_temp.u('e', n), 1000 + n::int, 1, 'draft', 0, 30,
          9000, 0, 9000, pg_temp.u('a', '1'));
  insert into jobs.estimate_lines (business_id, estimate_id, position, text, quantity, unit_cents, total_cents)
  values (pg_temp.u('b', '1'), pg_temp.u('q', n), 1, 'Rekey cylinder', 2, 4500, 9000)
$$;

-- Every email asked for, in order: events of one transaction have no order of their own.
create temp table emails (n text, k int, id uuid, event uuid);
create function pg_temp.note_email(n text) returns void language sql as $$
  insert into emails
  select note_email.n, (select count(*) + 1 from emails e where e.n = note_email.n),
         (o.payload ->> 'emailId')::uuid, o.id
    from platform.outbox o
   where o.name = 'EstimateSent' and o.payload ->> 'estimateId' = pg_temp.u('q', n)::text
     and o.id not in (select e.event from emails e)
$$;
create function pg_temp.email(n text, k int) returns uuid language sql as $$
  select e.id from emails e where e.n = email.n and e.k = email.k
$$;
create function pg_temp.event(n text, k int) returns uuid language sql as $$
  select e.event from emails e where e.n = event.n and e.k = event.k
$$;

-- One estimate function for a person, as the API runs it.
create function pg_temp.ask(person text, fn text, n text, business text default '1') returns jsonb
language sql as $$
  select pg_temp.api(person, format('select jobs.%I(%L, %L)', fn, pg_temp.u('b', business), pg_temp.u('q', n)))
$$;
create function pg_temp.resend(person text, n text) returns jsonb language plpgsql as $$
declare
  answer jsonb := pg_temp.ask(person, 'resend_estimate', n);
begin
  perform pg_temp.note_email(n);
  return answer;
end
$$;
create function pg_temp.send(person text, n text) returns void language plpgsql as $$
begin
  if pg_temp.outcome(pg_temp.ask(person, 'send_estimate', n)) is distinct from 'sent' then
    raise exception 'fixture: estimate % was not sent', n;
  end if;
  perform pg_temp.note_email(n);
end
$$;
-- Scenario n: Ann holds the job, and Olive sent its estimate.
create function pg_temp.scenario(n text) returns void language plpgsql as $$
begin
  perform pg_temp.customer(n);
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
  values (pg_temp.u('e', n), pg_temp.u('b', '1'), pg_temp.u('c', n), pg_temp.u('d', '1'),
          '77 Hidden St', pg_temp.u('a', '1'), 'accepted', pg_temp.u('a', '2'));
  perform pg_temp.draft(n);
  perform pg_temp.send('1', n);
end
$$;
create function pg_temp.save_email(n text, email text) returns void language sql as $$
  update customers.customers c set email = save_email.email
   where c.id = (select j.customer_id from jobs.jobs j where j.id = pg_temp.u('e', n)) $$;

-- What the listener reads for email k, and how it ended.
create function pg_temp.listener(n text, k int) returns jsonb language sql as $$
  select pg_temp.api(null, format('select messaging.estimate_email(%L, %L, %L)',
                                  pg_temp.u('b', '1'), pg_temp.u('q', n), pg_temp.email(n, k)))
$$;
create function pg_temp.settle(n text, k int, failed boolean, business text default '1') returns text
language sql as $$
  select pg_temp.outcome(pg_temp.api(null, format('select messaging.settle_estimate_email(%L, %L, %L, %L)',
    pg_temp.u('b', business), pg_temp.u('q', n), pg_temp.email(n, k), failed)))
$$;
-- Try number `try` of an event fails. Answers its new state.
create function pg_temp.fail_try(event uuid, try int) returns text language plpgsql as $$
begin
  update platform.outbox o set attempts = fail_try.try where o.id = fail_try.event;
  return pg_temp.api(null, format('select to_jsonb(platform.event_failed(%L, ''down''))', event)) #>> '{}';
end
$$;
-- The items the trigger planned for estimate n.
create function pg_temp.planned(n text) returns int language sql as $$
  select count(*)::int from platform.queue q
   where q.kind = 'messaging.estimate_email_failed' and q.payload ->> 'estimateId' = pg_temp.u('q', n)::text
$$;
create function pg_temp.planned_item(n text) returns text language sql as $$
  select string_agg(concat_ws(' ', q.state, coalesce(q.requested_by::text, 'no requester'),
                              q.run_at <= now(), q.business_id = pg_temp.u('b', '1'),
                              q.payload = jsonb_build_object('estimateId', pg_temp.u('q', n),
                                                             'emailId', pg_temp.email(n, 1))), ';')
    from platform.queue q
   where q.kind = 'messaging.estimate_email_failed' and q.payload ->> 'estimateId' = pg_temp.u('q', n)::text
$$;

create function pg_temp.saved(n text) returns jsonb language sql as $$
  select to_jsonb(e) from jobs.estimates e where e.id = pg_temp.u('q', n)
$$;
create function pg_temp.version_of(n text) returns text language sql as $$
  select concat_ws(' ', e.ctid, e.xmin, e.cmin) from jobs.estimates e where e.id = pg_temp.u('q', n)
$$;
-- The mark on the row: 'none', 'now' or 'before' (an hour ago). now() stands still in one transaction.
create function pg_temp.mark(n text) returns text language sql as $$
  select case (s ->> 'email_failed_at')::timestamptz
           when now() then 'now' when now() - interval '1 hour' then 'before'
           else coalesce(s ->> 'email_failed_at', 'none') end
    from pg_temp.saved(n) s
$$;
-- Writes columns past the triggers, as if time had passed. 'ok', or its SQLSTATE.
create function pg_temp.set_past(n text, changes text) returns text language plpgsql as $$
declare
  result text;
begin
  perform set_config('session_replication_role', 'replica', true);
  result := pg_temp.run(format('update jobs.estimates set %s where id = %L', changes, pg_temp.u('q', n)));
  perform set_config('session_replication_role', 'origin', true);
  return result;
end
$$;
-- Both marks as a person reads them: "null false", "now true", or "no key" while they are not there.
create function pg_temp.shown(answer jsonb) returns text language sql as $$
  select case when not coalesce(answer -> 'estimate' ?& array['email_failed_at', 'email_changed'], false)
              then coalesce(pg_temp.outcome(answer) || ' ', '') || 'no key'
              else case (answer -> 'estimate' ->> 'email_failed_at')::timestamptz
                     when now() then 'now' else coalesce(answer -> 'estimate' ->> 'email_failed_at', 'null') end
                   || ' ' || (answer -> 'estimate' ->> 'email_changed') end
$$;
create function pg_temp.reads(person text, n text) returns text language sql as $$
  select pg_temp.shown(pg_temp.ask(person, 'estimate', n))
$$;
-- Who has how many notices of job n, by name.
create function pg_temp.told(n text) returns text language sql as $$
  select coalesce(string_agg(t.name || ' ' || t.times, ',' order by t.name), 'nobody')
    from (select u.name, count(*) as times
            from messaging.notifications x join identity.users u on u.id = x.user_id
           where x.job_id = pg_temp.u('e', n) and x.category = 'estimate_email_failed'
           group by u.name) t
$$;

-- The marks ----------------------------------------------------------------------------------------

select pg_temp.scenario('1');
create temp table tries (try int, state text, planned int);
do $$
begin
  for n in 1..10 loop
    insert into tries values (n, pg_temp.fail_try(pg_temp.event('1', 1), n), null);
    update tries set planned = pg_temp.planned('1') where try = n;
  end loop;
end
$$;
select is(
  (select array_agg(state || ' ' || planned order by try) from tries) || pg_temp.planned_item('1'),
  array_fill('waiting 0'::text, array[9]) || array['failed 1', 'waiting no requester t t t'],
  'Given a sent estimate, when its `EstimateSent` fails the 10th time, then one `messaging.estimate_email_failed` item is planned with ids only; 9 failures plan none'
);

-- The other event has the same payload, so only its name keeps it out. The email's own is the check
-- that the trigger is there.
select pg_temp.scenario('2');
create temp table quiet_events as select platform.uuid_v7() as id;
insert into platform.outbox (id, business_id, name, payload, occurred_at)
  select q.id, pg_temp.u('b', '1'), 'EstimateDecided',
         jsonb_build_object('estimateId', pg_temp.u('q', '2'), 'emailId', pg_temp.email('2', 1)), now()
    from quiet_events q;
create temp table none_planned as
  select pg_temp.fail_try(q.id, 10) as other,
         pg_temp.api(null, format('select to_jsonb(platform.event_later(%L, now() + interval ''1 hour'')::text)',
                                  pg_temp.event('2', 1))) #>> '{}' as later
    from quiet_events q;
alter table none_planned add column planned int, add column own text;
update none_planned set planned = pg_temp.planned('2');
update none_planned set own = pg_temp.fail_try(pg_temp.event('2', 1), 10);
select is(
  (select array[other, later, planned::text, own, pg_temp.planned('2')::text] from none_planned),
  array['failed', '', '0', 'failed', '1'],
  'Given a sent estimate, when its event waits for tomorrow (`event_later`) or another event fails, then no `messaging.estimate_email_failed` item is planned'
);

select pg_temp.scenario('3');
create temp table twice as
  select pg_temp.set_past('3', 'updated_at = now() - interval ''1 hour''') as past, pg_temp.settle('3', 1, true) as first,
         null::text as shown, null::text as backdated, null::text as second;
update twice set shown = pg_temp.reads('1', '3');
update twice set backdated = pg_temp.set_past('3', 'email_failed_at = now() - interval ''1 hour''');
update twice set second = pg_temp.settle('3', 1, true);
select is(
  (select array[past, first, shown, backdated, second, pg_temp.mark('3'), pg_temp.told('3'),
                ((pg_temp.saved('3') ->> 'updated_at')::timestamptz = now() - interval '1 hour')::text] from twice),
  array['ok', 'failed', 'now false', 'ok', 'unchanged', 'before', 'Mia 1,Olive 1', 'true'],
  'Given a sent estimate, when its newest email is settled as failed, twice, then `email_failed_at` keeps the first time, `updated_at` stays, and each `job.view_all` holder has one `estimate_email_failed` notice, the tech none'
);

create temp table told_text as
  select 'notice' as source, to_jsonb(x)::text as row_text from messaging.notifications x
   where x.job_id = pg_temp.u('e', '3')
  union all
  select 'push', to_jsonb(o)::text from platform.outbox o
   where o.name = 'NotificationSaved' and o.payload ->> 'jobId' = pg_temp.u('e', '3')::text
  union all
  select 'queue', to_jsonb(q)::text from platform.queue q
   where q.kind = 'messaging.estimate_email_failed' and q.payload ->> 'estimateId' = pg_temp.u('q', '1')::text;
select is(
  (select array_agg(t.source || ' ' || t.rows || ' ' || t.personal order by t.source)
     from (select source, count(*) as rows,
                  count(*) filter (where row_text ~* 'carla|secret|hidden|5555320003|example\.com|\$') as personal
             from told_text group by source) t),
  array['notice 2 0', 'push 2 0', 'queue 1 0'],
  'Given a failed email, when the notice, the push event and the queue item are read, then none holds the customer, an address or an amount'
);

-- 4 approved, 5 declined, 6 expired, 7 replaced, 8 canceled job, 9 resent after a corrected email.
select pg_temp.scenario(n::text) from generate_series(4, 9) n;
create function pg_temp.by_hand(n text, decision text) returns text language sql as $$
  select pg_temp.outcome(pg_temp.api('1', format(
    'select jobs.decide_estimate_by_hand(%L, %L, %L, ''phone'', 9000)', pg_temp.u('b', '1'), pg_temp.u('q', n), decision)))
$$;
create function pg_temp.expire(n text) returns text language sql as $$
  select pg_temp.set_past(n, 'sent_at = sent_at - interval ''40 days'', valid_until = valid_until - interval ''40 days''')
$$;
create temp table ended as
  select pg_temp.by_hand('4', 'approved') || ' ' || pg_temp.by_hand('5', 'declined') || ' ' || pg_temp.expire('6') as how;
update jobs.estimates set status = 'replaced' where id = pg_temp.u('q', '7');
update jobs.jobs set status = 'canceled' where id = pg_temp.u('e', '8');
select pg_temp.save_email('9', 'new9@example.com');
select pg_temp.resend('1', '9');
create temp table not_marked as
  select n::text as n, pg_temp.settle(n::text, 1, true) as outcome from generate_series(4, 9) n;
select is(
  (select array_agg(concat_ws(' ', n, outcome, pg_temp.mark(n), pg_temp.told(n)) order by n) from not_marked)
    || (select how from ended) || pg_temp.settle('9', 2, true) || pg_temp.told('9'),
  array['4 unchanged none nobody', '5 unchanged none nobody', '6 unchanged none nobody',
        '7 unchanged none nobody', '8 unchanged none nobody', '9 unchanged none nobody',
        'decided decided ok', 'failed', 'Mia 1,Olive 1'],
  'Given a decided, expired or replaced estimate, a closed job or an older email, when it is settled as failed, then nothing is marked and nobody is told'
);

select pg_temp.scenario('10');
select pg_temp.scenario('11');
create temp table worked as
  select pg_temp.fail_try(pg_temp.event('10', 1), 10) as failed, pg_temp.settle('10', 1, true) as marked,
         null::text as before, null::text as rerun, null::text as settled, null::text as at_once,
         pg_temp.version_of('11') as row_before, pg_temp.listener('11', 1) ->> 'outcome' as read;
update worked set before = pg_temp.reads('1', '10'), rerun = platform.rerun_event(pg_temp.event('10', 1))::text;
update worked set settled = pg_temp.settle('10', 1, false), at_once = pg_temp.settle('11', 1, false);
select is(
  (select array[failed, marked, before, rerun, settled, pg_temp.reads('1', '10'), pg_temp.mark('10'),
                read, at_once, (row_before = pg_temp.version_of('11'))::text] from worked),
  array['failed', 'failed', 'now false', 'true', 'cleared', 'null false', 'none', 'send', 'unchanged', 'true'],
  'Given a failed email, when its event is rerun and settled as sent, then the mark is cleared; an email that worked at once writes nothing'
);

select pg_temp.scenario('12');
create temp table corrected (at int, shown text);
insert into corrected values (1, pg_temp.reads('1', '12'));
select pg_temp.save_email('12', 'corrected@example.com');
insert into corrected values (2, pg_temp.reads('1', '12'));
select pg_temp.save_email('12', null);
insert into corrected values (3, pg_temp.reads('1', '12'));
select pg_temp.save_email('12', 'carla12@example.com');
insert into corrected values (4, pg_temp.reads('1', '12'));
select is(
  (select array_agg(shown order by at) from corrected),
  array['null false', 'null true', 'null true', 'null false'],
  'Given a sent estimate, when the customer''s email is corrected or removed, then `email_changed` is true; set back, it is false'
);

-- 13 approved, 14 declined, 15 expired, 16 replaced, 17 canceled, 18 done: each had both marks.
select pg_temp.scenario(n::text) from generate_series(13, 18) n;
create temp table both_marks as
  select n::text as n, pg_temp.settle(n::text, 1, true) as settled, null::text as before
    from generate_series(13, 18) n;
select pg_temp.save_email(n, 'new' || n || '@example.com') from both_marks;
update both_marks set before = pg_temp.reads('1', n);
select pg_temp.by_hand('13', 'approved'), pg_temp.by_hand('14', 'declined'), pg_temp.expire('15');
update jobs.estimates set status = 'replaced' where id = pg_temp.u('q', '16');
update jobs.jobs set status = 'canceled' where id = pg_temp.u('e', '17');
update jobs.jobs set status = 'on_the_way' where id = pg_temp.u('e', '18');
update jobs.jobs set status = 'arrived' where id = pg_temp.u('e', '18');
update jobs.jobs set status = 'done' where id = pg_temp.u('e', '18');
select is(
  (select array_agg(concat_ws(' ', n, before, '->', pg_temp.reads('1', n)) order by n) from both_marks),
  (select array_agg(n || ' now true -> null false' order by n) from generate_series(13, 18) n),
  'Given a mark, when the estimate is decided, expires or is replaced, or its job closes, then it answers null and false'
);

-- The newest email ---------------------------------------------------------------------------------

select pg_temp.scenario('19');
select pg_temp.save_email('19', 'new19@example.com');
select pg_temp.resend('1', '19');
select is(
  array[pg_temp.listener('19', 1) ->> 'reason', pg_temp.listener('19', 2) ->> 'to',
        (select count(*)::text from emails where n = '19')],
  array['newer_email', 'new19@example.com', '2'],
  'Given an email that waits for tomorrow, when the email is corrected and it is resent, then the older one is skipped as newer_email and only the new address gets one email'
);

-- 20 was sent before this shipped: no email id on the row or in the event.
select pg_temp.scenario('20');
create temp table from_before as
  select pg_temp.set_past('20', 'last_email_id = null, emailed_inbox = null') as emptied,
         pg_temp.api(null, format('select messaging.estimate_email(%L, %L)', pg_temp.u('b', '1'), pg_temp.u('q', '20')))
           ->> 'outcome' as two_arguments, null::text as settled;
update emails set id = null where n = '20';
update from_before set settled = pg_temp.settle('20', 1, true);
select is(
  (select array[emptied, two_arguments, settled, pg_temp.mark('20')] from from_before),
  array['ok', 'send', 'failed', 'now'],
  'Given an event with no `emailId`, or the API before this one (two arguments), when it runs, then the email goes out as before, and one that failed is marked'
);

-- Permissions --------------------------------------------------------------------------------------

-- Ann adds job n and types `email`; the customer was known with carla<n>@example.com.
create function pg_temp.added(n text, email text, sender text) returns void language plpgsql as $$
begin
  perform pg_temp.customer(n);
  if pg_temp.outcome(pg_temp.api('2', format(
       'select jobs.add_own_job(new_id => %L, business => %L, customer_phone => %L, customer_name => %L,
          customer_email => %L, job_address => %L, job_type => %L, scheduled => null, quoted_cents => null,
          job_notes => null, fields => ''{}'', allow_open_job => true, place => null)',
       pg_temp.u('e', n), pg_temp.u('b', '1'), '+1555532' || lpad(n, 4, '0'), 'Typed', email, '1 Typed St',
       pg_temp.u('d', '1')))) is distinct from 'created' then
    raise exception 'fixture: job % was not added', n;
  end if;
  perform pg_temp.draft(n);
  perform pg_temp.send(sender, n);
  -- An hour ago, so a mark that moved updated_at would show.
  perform pg_temp.set_past(n, 'updated_at = now() - interval ''1 hour''');
end
$$;
select pg_temp.added('21', 'other@example.com', '2');
select pg_temp.added('22', null, '1');
select pg_temp.added('23', 'carla23@example.com', '2');
create temp table added as
  select n, pg_temp.ask('2', 'estimate', n) as before, pg_temp.settle(n, 1, true) as settled
    from unnest(array['21', '22', '23']) n;
select pg_temp.save_email(n, 'new' || n || '@example.com') from added;
select is(
  (select array_agg(concat_ws(' ', settled, pg_temp.reads('2', n), pg_temp.ask('2', 'estimate', n) = before,
                              pg_temp.reads('1', n)) order by n) from added),
  array_fill('failed null false t now true'::text, array[3]),
  'Given a tech who added the job, when the email failed or was corrected, then they read null and false, in the same answer as before, and the owner the marks'
);

-- Ann holds job 24; Dan is another tech, Bob owns business B.
select pg_temp.scenario('24');
create temp table others as select pg_temp.settle('24', 1, true, business => '2') as wrong, null::text as settled,
                                null::text as resent;
update others set settled = pg_temp.settle('24', 1, true);
select pg_temp.save_email('24', 'new24@example.com');
update others set resent = concat_ws(',', pg_temp.reads('2', '24'), pg_temp.reads('3', '24'), pg_temp.reads('5', '24'),
                                     pg_temp.outcome(pg_temp.resend('3', '24')), pg_temp.outcome(pg_temp.resend('5', '24')),
                                     pg_temp.outcome(pg_temp.ask('5', 'resend_estimate', '24', '2')),
                                     pg_temp.shown(pg_temp.resend('2', '24')));
select is(
  (select array[wrong, settled, resent, (select count(*)::text from emails where n = '24')]
     from others),
  array['unchanged', 'failed',
        'now true,not_found no key,not_found no key,not_found,not_found,not_found,null false', '2'],
  'Given a tech with the job given to them, when the email failed and was corrected, then they read both marks and may resend; another tech or business B gets not_found'
);

select is(
  array[
    pg_temp.outcome(pg_temp.api('1', format('select messaging.estimate_email(%L, %L, %L)',
      pg_temp.u('b', '1'), pg_temp.u('q', '24'), pg_temp.email('24', 1)))),
    pg_temp.outcome(pg_temp.api('1', format('select messaging.settle_estimate_email(%L, %L, %L, true)',
      pg_temp.u('b', '1'), pg_temp.u('q', '24'), pg_temp.email('24', 1))))],
  array['42501', '42501'],
  'Given a signed-in caller, when they run `estimate_email` or `settle_estimate_email`, then 42501'
);

select results_eq(
  $$select v.name::text, pg_get_function_identity_arguments(p.oid),
           (select string_agg(r, ' ' order by r)
              from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r
             where has_function_privilege(r, p.oid, 'execute'))
      from (values ('estimate_email'), ('resend_estimate'), ('settle_estimate_email')) v(name)
      left join pg_proc p on p.proname = v.name
                         and p.pronamespace in ('jobs'::regnamespace, 'messaging'::regnamespace)
     order by 1, 2$$,
  $$values ('estimate_email', 'business uuid, estimate_id uuid, email_id uuid', 'jovi_api'),
           ('resend_estimate', 'business uuid, estimate_id uuid', 'jovi_api'),
           ('settle_estimate_email', 'business uuid, estimate_id uuid, email_id uuid, failed boolean', 'jovi_api')$$,
  'Given the functions, when their grants are read, then only `jovi_api` may run them, each in one version'
);

-- The trigger plans this kind (scenario 1), and still no person can.
select is(
  (select array_agg(v.name || ' ' || (p.oid is not null) || ' ' ||
                    coalesce((select string_agg(r, ' ')
                                from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r
                               where has_function_privilege(r, p.oid, 'execute')), 'nobody') order by v.name)
     from (values ('claim_estimate_email'), ('estimate_email_state'), ('mark_estimate_email')) v(name)
     left join pg_proc p on p.proname = v.name and p.pronamespace = 'jobs'::regnamespace)
  || array[
    pg_temp.planned('1')::text,
    pg_temp.outcome(pg_temp.api('1', format(
      'select to_jsonb(platform.enqueue(%L, ''messaging.estimate_email_failed'', %L))', pg_temp.u('b', '1'),
      jsonb_build_object('estimateId', pg_temp.u('q', '1'), 'emailId', pg_temp.email('1', 1))))),
    pg_temp.planned('1')::text],
  array['claim_estimate_email true nobody', 'estimate_email_state true nobody', 'mark_estimate_email true nobody',
        '1', '42501', '1'],
  'Given the doors, when their grants are read, then no role may run them, and no member can enqueue `messaging.estimate_email_failed`'
);

-- Two versions of estimate 25, each mailed to the first address, then the customer is erased.
select pg_temp.scenario('25');
create temp table second_version as
  select (pg_temp.ask('1', 'revise_estimate', '25') -> 'estimate' ->> 'id')::uuid as id;
create temp table erasing as
  select pg_temp.outcome(pg_temp.api('1', format('select jobs.send_estimate(%L, %L)', pg_temp.u('b', '1'), id))) as sent,
         null::text as held, null::text as erased
    from second_version;
create function pg_temp.with_hash(source text) returns int language plpgsql as $$
declare
  found_rows int;
begin
  execute format('select count(*) from %s t where position(%L in to_jsonb(t)::text) > 0', source,
                 encode(messaging.email_hash('carla25@example.com'), 'hex')) into found_rows;
  return found_rows;
end
$$;
update erasing set held = pg_temp.with_hash('jobs.estimates')::text;
update jobs.jobs set status = 'canceled' where id = pg_temp.u('e', '25');
update erasing set erased = pg_temp.outcome(pg_temp.api('1', format('select customers.erase(%L, %L)',
                                                            pg_temp.u('b', '1'), pg_temp.u('c', '25'))));
select is(
  (select array[sent, held, erased, pg_temp.with_hash('jobs.estimates')::text, pg_temp.with_hash('audit.log')::text,
                (select c.personal::text from audit.columns c
                  where c.table_name = 'jobs.estimates' and c.column_name = 'emailed_inbox')] from erasing),
  array['sent', '2', 'erased', '0', '0', 'true'],
  'Given an erased customer, when `jobs.estimates` and the audit log are read, then no hash of their email is left'
);

select * from finish();
rollback;
