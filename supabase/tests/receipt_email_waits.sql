-- B692 acceptance in the database: when the receipt or the review request of a done job waits, when the
-- receipt failed, who may save it and who reads it (`jobs.job_detail`). The sends are in receipt.test.ts,
-- review-request.test.ts and their db tests (apps/api).
-- Spec: agent-os/specs/2026-12-26-0810-receipt-email-waits
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- Fixtures

-- Short ids: u('a', '1') a user, 'b' business, 'c' customer, 'd' job type, 'e' job, 'f' role. Scenario n
-- has its own customer and job n.
create function pg_temp.u(kind text, n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8692-' || rpad(to_hex(ascii(kind)), 4, '0') || lpad(n, 8, '0'))::uuid
$$;

-- Lock Pros (1), with an address and a Google place: Olive (1) owns it, Dani (2) is a tech, Mia (3) sees
-- every job but no customer. Bob (5) owns Bob Locks (2).
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n), '+1555692000' || n, now() from unnest(array['1', '2', '3', '5']) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555692000' || n, nm
    from unnest(array['1', '2', '3', '5'], array['Olive', 'Dani', 'Mia', 'Bob']) as t(n, nm);
insert into identity.businesses (id, name, phone, time_zone, default_tech_percent, address_street, address_city,
                                 address_region, address_postal_code, address_country, google_place_id,
                                 google_place_name)
  select pg_temp.u('b', n), nm, '+1555692009' || n, 'America/Chicago', 40, '9 Oak St', 'Austin', 'TX', '78701',
         'US', 'ChIJabc-692_' || n, nm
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
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select pg_temp.u('b', '1'), pg_temp.u('f', '13'), 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.u('b', b), pg_temp.u('a', who), pg_temp.u('f', r)
    from (values ('1', '1', '11'), ('1', '2', '12'), ('1', '3', '13'), ('2', '5', '21')) v(b, who, r);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.u('d', '1'), pg_temp.u('b', '1'), 'rekey', 'Rekey', 'key', 60);

grant usage on schema extensions to jovi_api, authenticated, anon, service_role;

-- A query's answer run as the API for `person` (null: no caller, as the listener and the queue), or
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
-- The same for a function whose answer does not matter: 'ok', or its SQLSTATE.
create function pg_temp.call(person text, statement text) returns text language sql as $$
  select coalesce(pg_temp.api(person, format('select to_jsonb(true) from (select %s) done', statement)) ->> 'sqlstate',
                  'ok')
$$;
-- Runs a write as the database owner: 'ok', or its SQLSTATE.
create function pg_temp.write(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;

-- Customer n and an arrived job of Dani's for them; `last` is where the job stops.
create function pg_temp.job(n text, last text default 'arrived') returns void language plpgsql as $$
declare
  s text;
begin
  insert into customers.customers (id, business_id, phone, name, email, last_address, job_count)
  values (pg_temp.u('c', n), pg_temp.u('b', '1'), '+1555693' || lpad(n, 4, '0'), 'Carla Secret',
          'carla' || n || '@example.com', '77 Hidden St', 1);
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
  values (pg_temp.u('e', n), pg_temp.u('b', '1'), pg_temp.u('c', n), pg_temp.u('d', '1'),
          '77 Hidden St', pg_temp.u('a', '1'), 'accepted', pg_temp.u('a', '2'));
  if last = 'arrived' then
    foreach s in array array['on_the_way', 'arrived'] loop
      update jobs.jobs set status = s where id = pg_temp.u('e', n);
    end loop;
  end if;
end
$$;
-- Olive closes job n done.
create function pg_temp.close(n text) returns void language plpgsql as $$
declare
  answer jsonb := pg_temp.api('1', format('select jobs.close_job(%L, %L, ''done'', %L, null)',
    pg_temp.u('b', '1'), pg_temp.u('e', n), jsonb_build_object(
      'amount_cents', 37000, 'parts', '[]'::jsonb, 'payment_method', 'cash', 'paid_to', 'tech',
      'tech_percent', 40, 'tech_share_cents', 14800, 'business_share_cents', 22200,
      'balance_change_cents', -22200)));
begin
  if answer ->> 'outcome' is distinct from 'closed' then
    raise exception 'fixture: job % was not closed: %', n, answer;
  end if;
end
$$;
create function pg_temp.done_job(n text) returns void language plpgsql as $$
begin
  perform pg_temp.job(n);
  perform pg_temp.close(n);
  -- The event a receipt goes out by: a close wrote it before B717, the owner's Send receipt since.
  insert into platform.outbox (business_id, name, payload, occurred_at)
  select e.business_id, 'JobDone', jsonb_build_object('jobId', e.job_id, 'eventId', e.id), now()
    from jobs.job_events e where e.job_id = pg_temp.u('e', n) and e.to_status = 'done';
end
$$;

-- What the API saves, with no caller unless `person` is given.
create function pg_temp.hold(what text, n text, hours numeric default 5, business text default '1',
                             person text default null) returns text language sql as $$
  select pg_temp.call(person, format('messaging.hold_%s(%L::uuid, %L::uuid, %L::timestamptz)', what,
    pg_temp.u('b', business), pg_temp.u('e', n), now() + hours * interval '1 hour'))
$$;
create function pg_temp.fail(n text, business text default '1', person text default null) returns text
language sql as $$
  select pg_temp.call(person, format('messaging.mark_receipt_failed(%L::uuid, %L::uuid)',
                                     pg_temp.u('b', business), pg_temp.u('e', n)))
$$;
create function pg_temp.send(n text, business text default '1', person text default null) returns text
language sql as $$
  select pg_temp.call(person, format('messaging.mark_receipt_sent(%L::uuid, %L::uuid)',
                                     pg_temp.u('b', business), pg_temp.u('e', n)))
$$;

-- 'waits' until 5 hours from now, 'set' for any other time, 'null', or 'no key' while there is none.
create function pg_temp.word(job jsonb, key text) returns text language sql as $$
  select case when job is null or not job ? key then 'no key'
              when job ->> key is null then 'null'
              when (job ->> key)::timestamptz = now() + interval '5 hours' then 'waits'
              else 'set' end
$$;
create function pg_temp.detail(person text, n text, business text default '1') returns jsonb language sql as $$
  select pg_temp.api(person, format('select jobs.job_detail(%L, %L)', pg_temp.u('b', business), pg_temp.u('e', n)))
$$;
-- What the job says: the receipt's wait, its failure and the review request's wait.
create function pg_temp.reads(n text, person text default '1') returns text language sql as $$
  select concat_ws(' ', pg_temp.word(a -> 'job', 'receipt_waits_until'), pg_temp.word(a -> 'job', 'receipt_failed_at'),
                   pg_temp.word(a -> 'job', 'review_request_waits_until'))
    from pg_temp.detail(person, n) a
$$;
-- `receiptSentAt` of the job's money.
create function pg_temp.sent_at(n text) returns text language sql as $$
  select pg_temp.word(pg_temp.api('1', format('select jobs.job_money(%L, %L)', pg_temp.u('b', '1'), pg_temp.u('e', n)))
                        -> 'money', 'receipt_sent_at')
$$;

-- What happens in between.
-- The time of a saved column moves `ago` back, as if time had passed.
create function pg_temp.passed(tbl text, col text, n text, ago text default '1 minute') returns text language sql as $$
  select pg_temp.write(format('update messaging.%I set %I = now() - %L::interval where job_id = %L',
                              tbl, col, ago, pg_temp.u('e', n)))
$$;
create function pg_temp.remove_email(n text) returns text language sql as $$
  select pg_temp.write(format('update customers.customers set email = null where id = %L', pg_temp.u('c', n)))
$$;
create function pg_temp.unsubscribe(n text) returns text language sql as $$
  select pg_temp.call(null, format('messaging.unsubscribe_email(%L::uuid, %L)', pg_temp.u('b', '1'),
                                   'carla' || n || '@example.com'))
$$;
create function pg_temp.email_invoice(n text) returns text language sql as $$
  select pg_temp.write(format(
    $q$insert into documents.invoices (business_id, job_id, number, version, status, tax_basis_points,
         subtotal_cents, tax_cents, total_cents, created_by, sent_at, business_name, sent_to, email_asked_at)
       values (%L, %L, %L, 1, 'sent', 0, 9000, 0, 9000, %L, now(), 'Lock Pros', 'carla@example.com', now())$q$,
    pg_temp.u('b', '1'), pg_temp.u('e', n), 1000 + n::int, pg_temp.u('a', '1')))
$$;
-- Reads job n while Lock Pros has no such thing, then gives it back.
create function pg_temp.reads_without(what text, n text) returns text language plpgsql as $$
declare
  answer text;
  before identity.businesses;
begin
  select * into before from identity.businesses where id = pg_temp.u('b', '1');
  if what = 'place' then
    update identity.businesses set google_place_id = null, google_place_name = null where id = before.id;
  else
    update identity.businesses set address_street = null, address_city = null, address_region = null,
           address_postal_code = null, address_country = null where id = before.id;
  end if;
  answer := pg_temp.reads(n);
  update identity.businesses set google_place_id = before.google_place_id, google_place_name = before.google_place_name,
         address_street = before.address_street, address_city = before.address_city,
         address_region = before.address_region, address_postal_code = before.address_postal_code,
         address_country = before.address_country where id = before.id;
  return answer;
end
$$;
-- The outbox's try number `tries` of the job's event failed; 10 is the last. Answers its state then.
create function pg_temp.try_fails(n text, event text, tries int) returns text language plpgsql as $$
declare
  row_id uuid;
begin
  update platform.outbox set attempts = tries
   where name = event and payload ->> 'jobId' = pg_temp.u('e', n)::text and state = 'waiting'
  returning id into row_id;
  return coalesce(pg_temp.api(null, format('select to_jsonb(platform.event_failed(%L, ''down''))', row_id)) #>> '{}',
                  'no event');
end
$$;
create function pg_temp.run_again(n text) returns text language sql as $$
  select platform.rerun_event(o.id)::text from platform.outbox o
   where o.name = 'JobDone' and o.payload ->> 'jobId' = pg_temp.u('e', n)::text
$$;
create function pg_temp.erase(n text) returns text language sql as $$
  select pg_temp.api('1', format('select customers.erase(%L, %L)', pg_temp.u('b', '1'), pg_temp.u('c', n))) ->> 'outcome'
$$;

create function pg_temp.receipts(n text) returns text language sql as $$
  select count(*)::text from messaging.receipt_sends where job_id = pg_temp.u('e', n)
$$;

-- Runs the steps one after the other, each seeing what the last one wrote, and answers what each said.
create function pg_temp.story(variadic steps text[]) returns text[] language plpgsql as $$
declare
  step text;
  said text;
  answers text[] := '{}';
begin
  foreach step in array steps loop
    execute 'select (pg_temp.' || step || ')::text' into said;
    answers := answers || coalesce(said, 'nothing');
  end loop;
  return answers;
end
$$;

-- Marks --------------------------------------------------------------------------------------------

select pg_temp.done_job(n::text) from generate_series(1, 21) n;

select is(
  pg_temp.story($$hold('receipt', '1')$$, $$reads('1')$$),
  array['ok', 'waits null null'],
  'Given a done job, when its receipt is held, then `getJobDetail` answers `receiptWaitsUntil` with that time and the other two null'
);

select is(
  pg_temp.story($$hold('receipt', '2')$$, $$sent_at('2')$$, $$send('2')$$, $$reads('2')$$, $$sent_at('2')$$),
  array['ok', 'null', 'ok', 'null null null', 'set'],
  'Given a held receipt, when it goes out, then `receiptWaitsUntil` and `receiptFailedAt` are null and `receiptSentAt` is set'
);

-- shape.md, "Data": a failure stays alone, with its first time.
create function pg_temp.failed_for(n text) returns text language sql as $$
  select pg_temp.api('1', format('select jobs.job_detail(%L, %L)', pg_temp.u('b', '1'), pg_temp.u('e', n)))
           -> 'job' ->> 'receipt_failed_at' = to_jsonb(now() - interval '1 hour') #>> '{}'
$$;
select is(
  pg_temp.story($$hold('receipt', '3')$$, $$fail('3')$$, $$reads('3')$$,
                $$passed('receipt_sends', 'failed_at', '3', '1 hour')$$, $$fail('3')$$,
                $$reads('3')$$, $$failed_for('3')$$),
  array['ok', 'ok', 'null set null', 'ok', 'ok', 'null set null', 'true'],
  'Given a held receipt, when it fails for good, then `receiptFailedAt` is set and `receiptWaitsUntil` is null'
);

select is(
  pg_temp.story($$hold('receipt', '4')$$, $$hold('review_request', '4')$$, $$reads('4')$$,
                $$passed('receipt_sends', 'waits_until', '4')$$, $$reads('4')$$,
                $$passed('review_requests', 'waits_until', '4')$$, $$reads('4')$$),
  array['ok', 'ok', 'waits null waits', 'ok', 'null null waits', 'ok', 'null null null'],
  'Given a held receipt or review request whose time has passed, when the job is read, then its wait is null'
);

select is(
  pg_temp.story($$hold('receipt', '5')$$, $$reads('5')$$, $$reads_without('address', '5')$$, $$email_invoice('5')$$,
                $$reads('5')$$,
                $$hold('receipt', '6')$$, $$reads('6')$$, $$remove_email('6')$$, $$reads('6')$$),
  array['ok', 'waits null null', 'null null null', 'ok', 'null null null',
        'ok', 'waits null null', 'ok', 'null null null'],
  'Given a held receipt, when an invoice was emailed or the customer''s email was removed since, then `receiptWaitsUntil` is null'
);

select is(
  pg_temp.story($$fail('7')$$, $$reads('7')$$, $$email_invoice('7')$$, $$reads('7')$$),
  array['ok', 'null set null', 'ok', 'null null null'],
  'Given a failed receipt, when an invoice was emailed since, then `receiptFailedAt` is null'
);

create function pg_temp.sent_an_hour_ago(n text) returns text language sql as $$
  select count(*) || ' ' || coalesce(bool_and(sent_at = now() - interval '1 hour')::text, 'none')
    from messaging.receipt_sends where job_id = pg_temp.u('e', n)
$$;
select is(
  pg_temp.story($$send('8')$$, $$passed('receipt_sends', 'sent_at', '8', '1 hour')$$, $$hold('receipt', '8')$$,
                $$fail('8')$$, $$send('8')$$, $$reads('8')$$, $$sent_an_hour_ago('8')$$),
  array['ok', 'ok', 'ok', 'ok', 'ok', 'null null null', '1 true'],
  'Given a receipt that went out, when a late hold or failure comes, then nothing changes; the first `sent_at` stays'
);

select is(
  pg_temp.story($$try_fails('9', 'JobDone', 10)$$, $$reads('9')$$, $$run_again('9')$$, $$send('9')$$, $$reads('9')$$,
                $$sent_at('9')$$),
  array['failed', 'null set null', 'true', 'ok', 'null null null', 'set'],
  'Given a failed receipt whose event is run again and sent, then `receiptFailedAt` is null and `receiptSentAt` is set'
);

-- The held run goes out by itself; when that one is given up too, the job says so again.
select pg_temp.done_job('25');
select is(
  pg_temp.story($$try_fails('25', 'JobDone', 10)$$, $$reads('25')$$, $$run_again('25')$$, $$hold('receipt', '25')$$,
                $$reads('25')$$, $$try_fails('25', 'JobDone', 10)$$, $$reads('25')$$),
  array['failed', 'null set null', 'true', 'ok', 'waits null null', 'failed', 'null set null'],
  'Given a failed receipt whose event is run again and held back, then `receiptWaitsUntil` is set and `receiptFailedAt` is null'
);

select is(
  pg_temp.story($$try_fails('10', 'JobMovedOnTheWay', 10)$$, $$reads('10')$$, $$try_fails('10', 'JobDone', 3)$$,
                $$reads('10')$$, $$try_fails('10', 'JobDone', 10)$$, $$reads('10')$$),
  array['failed', 'null null null', 'waiting', 'null null null', 'failed', 'null set null'],
  'Given a `JobDone` event the outbox gives up on, then `receiptFailedAt` is set; another event, or a failed try that will be tried again, sets nothing'
);

-- 22 has no saved email from the start, 23 was invoiced: nothing was to be sent. 24, the control, has both.
select pg_temp.done_job(n) from unnest(array['22', '23', '24']) n;
select is(
  pg_temp.story($$remove_email('22')$$, $$try_fails('22', 'JobDone', 10)$$, $$reads('22')$$,
                $$email_invoice('23')$$, $$try_fails('23', 'JobDone', 10)$$, $$receipts('22')$$, $$receipts('23')$$,
                $$try_fails('24', 'JobDone', 10)$$, $$reads('24')$$, $$receipts('24')$$),
  array['ok', 'failed', 'null null null', 'ok', 'failed', '0', '0', 'failed', 'null set null', '1'],
  'Given a customer with no saved email, or an invoice emailed instead, when the outbox gives up on `JobDone`, then nothing is marked'
);

-- For one step every write of a mark fails. The sequence counts them: it keeps its number when the
-- failed write is undone.
create temp sequence refused;
create function pg_temp.refuse() returns trigger language plpgsql as $$
begin
  perform nextval('pg_temp.refused');
  raise exception 'no mark today';
end
$$;
create function pg_temp.no_marks(is_on boolean) returns text language plpgsql as $$
begin
  if is_on then
    create trigger refuse before insert or update on messaging.receipt_sends
      for each row execute function pg_temp.refuse();
  else
    drop trigger refuse on messaging.receipt_sends;
  end if;
  return 'ok';
end
$$;
create function pg_temp.state_of(n text) returns text language sql as $$
  select o.state from platform.outbox o where o.name = 'JobDone' and o.payload ->> 'jobId' = pg_temp.u('e', n)::text
$$;
create function pg_temp.tried_to_mark() returns text language sql as $$
  select is_called::text from pg_temp.refused
$$;
select is(
  pg_temp.story($$no_marks(true)$$, $$try_fails('11', 'JobDone', 10)$$, $$no_marks(false)$$, $$state_of('11')$$,
                $$tried_to_mark()$$, $$reads('11')$$),
  array['ok', 'failed', 'ok', 'failed', 'true', 'null null null'],
  'Given the mark can''t be saved when the outbox gives up, then the event is still `failed` and nothing is thrown'
);

select is(
  pg_temp.story($$hold('review_request', '12')$$, $$reads('12')$$),
  array['ok', 'null null waits'],
  'Given a done job, when its review request is held, then `reviewRequestWaitsUntil` is that time'
);

select is(
  pg_temp.story($$hold('review_request', '13', 23.5)$$, $$reads('13')$$, $$hold('review_request', '13', 24.5)$$,
                $$reads('13')$$),
  array['ok', 'null null set', 'ok', 'null null null'],
  'Given a review request held until more than 24 hours after the close, then `reviewRequestWaitsUntil` is null'
);

-- A receipt still goes to who unsubscribed, so 14's keeps its wait.
select is(
  pg_temp.story($$hold('receipt', '14')$$, $$hold('review_request', '14')$$, $$unsubscribe('14')$$, $$reads('14')$$,
                $$hold('review_request', '15')$$, $$reads('15')$$, $$reads_without('place', '15')$$,
                $$reads_without('address', '15')$$, $$remove_email('15')$$, $$reads('15')$$),
  array['ok', 'ok', 'ok', 'waits null null',
        'ok', 'null null waits', 'null null null', 'null null null', 'ok', 'null null null'],
  'Given a held review request, when the customer unsubscribed, the email was removed or the Place ID is gone, then it is null'
);

select pg_temp.job('30');
select is(
  pg_temp.story($$reads('16')$$, $$reads('30')$$),
  array['null null null', 'null null null'],
  'Given a done job with nothing held or failed, or a job that is not done, then all three are null'
);

-- Permissions --------------------------------------------------------------------------------------

select is(
  pg_temp.story($$fail('17')$$, $$hold('review_request', '17')$$, $$hold('receipt', '18')$$,
                $$reads('17')$$, $$reads('18')$$, $$reads('17', '3')$$, $$reads('18', '3')$$,
                $$erase('17')$$, $$erase('18')$$, $$reads('17')$$, $$reads('18')$$),
  array['ok', 'ok', 'ok', 'null set waits', 'waits null null', 'null null null', 'null null null',
        'erased', 'erased', 'null null null', 'null null null'],
  'Given `job.view_all` without `customer.view`, or an erased customer, when the job is read, then all three are null'
);

select is(
  pg_temp.story($$hold('receipt', '19')$$, $$reads('19')$$, $$detail('2', '19')$$),
  array['ok', 'waits null null', '{"sqlstate": "42501"}'],
  'Given a tech, when they ask for the detail, then they are refused as before'
);

select is(
  pg_temp.story($$hold('receipt', '20')$$, $$reads('20')$$, $$detail('5', '20', '2')$$),
  array['ok', 'waits null null', '{"outcome": "not_found"}'],
  'Given an owner of business B, when they read A''s job, then 404'
);

-- 21 is done, 31 arrived, 32 deleted since, 33 closed early by the owner: no review request is planned.
select pg_temp.job('31'), pg_temp.done_job('32'), pg_temp.job('33', 'accepted');
select pg_temp.close('33');
update jobs.jobs set deleted_at = now() where id = pg_temp.u('e', '32');
create function pg_temp.saved(n text) returns text language sql as $$
  select (select count(*) from messaging.receipt_sends s where s.job_id = pg_temp.u('e', n))
      || ' receipts, waits: '
      || coalesce((select string_agg(pg_temp.word(to_jsonb(r), 'waits_until'), ' ')
                     from messaging.review_requests r where r.job_id = pg_temp.u('e', n)), 'none')
$$;
select is(
  pg_temp.story($$hold('receipt', '21', 5, '2')$$, $$fail('21', '2')$$, $$send('21', '2')$$, $$hold('review_request', '21', 5, '2')$$,
                $$saved('21')$$,
                $$hold('receipt', '31')$$, $$fail('31')$$, $$send('31')$$, $$hold('review_request', '31')$$, $$saved('31')$$,
                $$hold('receipt', '32')$$, $$fail('32')$$, $$send('32')$$, $$hold('review_request', '32')$$, $$saved('32')$$,
                $$hold('review_request', '33')$$, $$saved('33')$$),
  array['ok', 'ok', 'ok', 'ok', '0 receipts, waits: null', 'ok', 'ok', 'ok', 'ok', '0 receipts, waits: none',
        'ok', 'ok', 'ok', 'ok', '0 receipts, waits: null', 'ok', '0 receipts, waits: none'],
  'Given business B''s id with A''s job, or a job that is not done, when a receipt or review request is held, or a receipt failed or sent, then nothing is written'
);

create function pg_temp.may(function_name text) returns text language sql as $$
  select case when to_regprocedure(function_name) is null then 'missing' else coalesce((
    select string_agg(r, ',' order by r) from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r
     where has_function_privilege(r, to_regprocedure(function_name), 'execute')), 'nobody') end
$$;
-- A missing function would answer 42883, no right 42501: the grants tell the two refusals apart.
select is(
  pg_temp.story($$hold('receipt', '21', 5, '1', '1')$$, $$fail('21', '1', '1')$$, $$send('21', '1', '1')$$,
                $$hold('review_request', '21', 5, '1', '1')$$, $$saved('21')$$,
                $$may('messaging.hold_receipt(uuid,uuid,timestamptz)')$$,
                $$may('messaging.mark_receipt_failed(uuid,uuid)')$$,
                $$may('messaging.hold_review_request(uuid,uuid,timestamptz)')$$,
                $$may('messaging.done_job_emails(uuid,uuid)')$$, $$may('messaging.receipt_gave_up()')$$),
  array['42501', '42501', '42501', '42501', '0 receipts, waits: null', 'jovi_api', 'jovi_api', 'jovi_api', 'nobody', 'nobody'],
  'Given a signed-in caller, when they call `hold_receipt`, `mark_receipt_failed`, `mark_receipt_sent` or `hold_review_request`, then 42501; `done_job_emails` and `receipt_gave_up` are granted to no one'
);

select is(
  pg_temp.story($$hold('receipt', '21', null)$$, $$hold('review_request', '21', null)$$,
                $$hold('receipt', '21', 25.01)$$, $$hold('review_request', '21', 25.01)$$, $$saved('21')$$,
                $$hold('receipt', '21', 25)$$, $$hold('review_request', '21', 25)$$, $$saved('21')$$),
  array['22023', '22023', '22023', '22023', '0 receipts, waits: null', 'ok', 'ok', '1 receipts, waits: set'],
  'Given a time that is null or more than 25 hours ahead, when an email is held, then it is refused (22023)'
);

select * from finish();
rollback;
