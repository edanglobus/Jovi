-- B717 acceptance in the database: a done close sends no receipt; the owner asks for it
-- (`messaging.ask_receipt`), and reads where it stands. The API side is in send-receipt.routes.db.test.ts.
-- Spec: agent-os/specs/2026-12-26-0845-owner-sends-receipt
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Fixtures

-- Short ids: u('a', '1') a user, 'b' business, 'c' customer, 'd' job type, 'e' job, 'f' role. Scenario n
-- has its own customer and job n.
create function pg_temp.u(kind text, n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8717-' || rpad(to_hex(ascii(kind)), 4, '0') || lpad(n, 8, '0'))::uuid
$$;

-- Lock Pros (1), with an address and a Google place: Olive (1) owns it, Dani (2) is a tech, Mia (3) sees
-- every job but no customer. Bob (5) owns Bob Locks (2).
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n), '+1555717000' || n, now() from unnest(array['1', '2', '3', '5']) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555717000' || n, nm
    from unnest(array['1', '2', '3', '5'], array['Olive', 'Dani', 'Mia', 'Bob']) as t(n, nm);
insert into identity.businesses (id, name, phone, time_zone, default_tech_percent, address_street, address_city,
                                 address_region, address_postal_code, address_country, google_place_id,
                                 google_place_name)
  select pg_temp.u('b', n), nm, '+1555717009' || n, 'America/Chicago', 40, '9 Oak St', 'Austin', 'TX', '78701',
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
  values (pg_temp.u('c', n), pg_temp.u('b', '1'), '+1555718' || lpad(n, 4, '0'), 'Carla Secret',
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


create function pg_temp.ask(n text, person text default '1', email text default null, business text default '1')
returns text language sql as $$
  select coalesce(a ->> 'outcome', a ->> 'sqlstate')
    from pg_temp.api(person, format('select messaging.ask_receipt(%L, %L, %L)', pg_temp.u('b', business),
                                    pg_temp.u('e', n), email)) a
$$;
-- The JobDone rows of job n, and how many different sendIds they have.
create function pg_temp.events(n text) returns text language sql as $$
  select count(*) || '/' || count(distinct payload ->> 'sendId') from platform.outbox
   where name = 'JobDone' and payload ->> 'jobId' = pg_temp.u('e', n)::text
     and payload ->> 'eventId' = (select e.id::text from jobs.job_events e
                                   where e.job_id = pg_temp.u('e', n) and e.to_status = 'done')
$$;
create function pg_temp.reviews(n text) returns text language sql as $$
  select count(*)::text from messaging.review_requests where job_id = pg_temp.u('e', n)
$$;
-- What the job's detail says: to, invoiced, asked, sent, failed; or 'none'.
create function pg_temp.reads(n text, person text default '1') returns text language sql as $$
  select case when a -> 'job' -> 'receipt' = 'null'::jsonb then 'none'
              else concat_ws(' ', coalesce(a #>> '{job,receipt,to}', '-'), a #>> '{job,receipt,invoiced}',
                case when a #>> '{job,receipt,asked_at}' is null then '-'
                     when (a #>> '{job,receipt,asked_at}')::timestamptz = now() then 'asked' else 'before' end,
                case when a #>> '{job,receipt,sent_at}' is null then '-' else 'sent' end,
                case when a #>> '{job,receipt_failed_at}' is null then '-' else 'failed' end) end
    from pg_temp.api(person, format('select jobs.job_detail(%L, %L)', pg_temp.u('b', '1'), pg_temp.u('e', n))) a
$$;
-- The page of the link mailed to `mailed`; null: a link from before B717.
create function pg_temp.page(n text, mailed text default 'saved') returns text language sql as $$
  select pg_temp.api(null, format('select messaging.receipt_page(%L, %L, %L)', pg_temp.u('b', '1'), pg_temp.u('e', n),
    encode(messaging.email_hash(case mailed when 'saved' then 'carla' || n || '@example.com' else mailed end), 'hex')))
           ->> 'outcome'
$$;
create function pg_temp.ago(n text, days int) returns text language plpgsql as $$
begin
  update messaging.receipt_sends set sent_at = now() - days * interval '1 day',
         asked_at = now() - days * interval '1 day' where job_id = pg_temp.u('e', n);
  return 'ok';
end
$$;
-- Moves the close itself back, past the lock on a closed job.
create function pg_temp.closed_ago(n text, days int) returns text language plpgsql as $$
begin
  set local session_replication_role = replica;
  update jobs.jobs set closed_at = now() - days * interval '1 day' where id = pg_temp.u('e', n);
  set local session_replication_role = origin;
  return 'ok';
end
$$;
create function pg_temp.no_email(n text) returns text language sql as $$
  select pg_temp.write(format('update customers.customers set email = null where id = %L', pg_temp.u('c', n)))
$$;
create function pg_temp.gives_up(n text) returns text language plpgsql as $$
declare
  row_id uuid;
begin
  update platform.outbox set attempts = 10
   where name = 'JobDone' and payload ->> 'jobId' = pg_temp.u('e', n)::text and state = 'waiting'
  returning id into row_id;
  return pg_temp.api(null, format('select to_jsonb(platform.event_failed(%L, ''down''))', row_id)) #>> '{}';
end
$$;
create function pg_temp.email_invoice(n text) returns text language sql as $$
  select pg_temp.write(format(
    $q$insert into documents.invoices (business_id, job_id, number, version, status, tax_basis_points,
         subtotal_cents, tax_cents, total_cents, created_by, sent_at, business_name, sent_to, email_asked_at)
       values (%L, %L, %L, 1, 'sent', 0, 9000, 0, 9000, %L, now(), 'Lock Pros', 'carla@example.com', now())$q$,
    pg_temp.u('b', '1'), pg_temp.u('e', n), 1000 + n::int, pg_temp.u('a', '1')))
$$;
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

select pg_temp.done_job(n::text) from generate_series(1, 9) n;
select pg_temp.job('10', 'accepted');
select pg_temp.close('10');
select pg_temp.job('11');

select is(
  pg_temp.story($$events('1')$$, $$reviews('1')$$, $$events('10')$$, $$reviews('10')$$, $$reads('1')$$),
  array['0/0', '1', '0/0', '0', 'carla1@example.com false - - -'],
  'Given a job closed as done, from arrived or early, then no JobDone row is written; the review request is planned only from arrived'
);

select is(
  pg_temp.story($$ask('1')$$, $$events('1')$$, $$reads('1')$$, $$ask('10')$$, $$events('10')$$),
  array['asked', '1/1', 'carla1@example.com false asked - -', 'asked', '1/1'],
  'Given the owner asks for a done job, also one closed early, then one JobDone row has the job, its done event and a sendId'
);

select is(
  pg_temp.story($$ask('1')$$, $$hold('receipt', '1')$$, $$ask('1')$$, $$events('1')$$),
  array['going', 'ok', 'going', '1/1'],
  'Given a receipt on its way or held back, when the owner asks again, then no second row is written'
);

select is(
  pg_temp.story($$send('1')$$, $$reads('1')$$, $$ask('1')$$, $$reads('1')$$, $$fail('1')$$, $$reads('1')$$,
                $$ask('1')$$, $$reads('1')$$, $$events('1')$$),
  array['ok', 'carla1@example.com false asked sent -', 'asked', 'carla1@example.com false asked - -', 'ok',
        'carla1@example.com false asked - failed', 'asked', 'carla1@example.com false asked - -', '3/3'],
  'Given a receipt that was sent or failed, when the owner asks again, then a new row has another sendId and the old outcome is cleared'
);

select is(
  pg_temp.story($$ask('11')$$, $$email_invoice('2')$$, $$ask('2')$$, $$reads('2')$$, $$no_email('3')$$, $$ask('3')$$,
                $$reads('3')$$, $$ask('3', '1', 'new@example.com')$$, $$reads('3')$$, $$events('2')$$, $$reads('11')$$),
  array['illegal', 'ok', 'job_invoiced', 'carla2@example.com true - - -', 'ok', 'no_customer_email',
        '- false - - -', 'asked', 'new@example.com false asked - -', '0/0', 'none'],
  'Given a job not done, an emailed invoice or no customer email, then each has its own answer; an email given is saved and used'
);

create function pg_temp.without_address(n text) returns text language plpgsql as $$
declare
  answer text;
begin
  update identity.businesses set address_street = null, address_city = null, address_region = null,
         address_postal_code = null, address_country = null where id = pg_temp.u('b', '1');
  answer := pg_temp.ask(n);
  update identity.businesses set address_street = '9 Oak St', address_city = 'Austin', address_region = 'TX',
         address_postal_code = '78701', address_country = 'US' where id = pg_temp.u('b', '1');
  return answer;
end
$$;
select is(
  pg_temp.story($$without_address('4')$$, $$events('4')$$), array['no_business_address', '0/0'],
  'Given a business with no address, then nothing is written'
);

select is(
  pg_temp.story($$ask('5', '2')$$, $$ask('5', '3')$$, $$ask('5', '5')$$, $$ask('5', '5', null, '2')$$, $$ask('5', null)$$,
                $$events('5')$$, $$reads('5', '3')$$),
  array['not_found', 'not_found', 'not_found', 'not_found', 'not_found', '0/0', 'none'],
  'Given a tech, someone without the owner''s key, the owner of another business or no caller, when they ask, then nothing is written'
);

select is(
  pg_temp.story($$closed_ago('6', 8)$$, $$page('6')$$, $$ask('6')$$, $$send('6')$$, $$page('6')$$, $$ago('6', 8)$$,
                $$page('6')$$),
  array['ok', 'expired', 'asked', 'ok', 'found', 'ok', 'expired'],
  'Given a receipt sent 8 days after the close, then its page is found; 8 days after both, it is expired'
);

select is(
  pg_temp.story($$page('6')$$, $$ask('6', '1', 'right@example.com')$$, $$send('6')$$, $$page('6')$$, $$page('6', null)$$,
                $$page('6', 'right@example.com')$$, $$reads('6')$$),
  array['expired', 'asked', 'ok', 'expired', 'expired', 'found', 'right@example.com false asked sent -'],
  'Given a corrected email, when the receipt is sent again, then only the link to the new address opens, not an old one'
);

select is(
  pg_temp.story($$ask('9')$$, $$ask('9', '1', 'late@example.com')$$, $$reads('9')$$, $$events('9')$$),
  array['asked', 'going', 'carla9@example.com false asked - -', '1/1'],
  'Given a receipt on its way, when another email is given, then it is not saved'
);

select is(
  pg_temp.story($$ask('7')$$, $$no_email('7')$$, $$gives_up('7')$$, $$reads('7')$$),
  array['asked', 'ok', 'failed', '- false asked - failed'],
  'Given a receipt asked for whose email is gone when the outbox gives up, then it is marked failed'
);

create function pg_temp.asked_days_ago(n text) returns text language plpgsql as $$
begin
  update messaging.receipt_sends set asked_at = now() - interval '25 hours' where job_id = pg_temp.u('e', n);
  return 'ok';
end
$$;
select is(
  pg_temp.story($$ask('8')$$, $$asked_days_ago('8')$$, $$ask('8')$$, $$events('8')$$),
  array['asked', 'ok', 'asked', '2/2'],
  'Given a receipt with no outcome for over a day, then the owner may ask again'
);

select is(
  (select jsonb_object_agg(p.oid::regprocedure::text, has_function_privilege('jovi_api', p.oid, 'execute')
            or has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.oid in ('jobs.is_live_job(uuid,uuid)'::regprocedure,
       'messaging.receipt_facts(uuid,uuid)'::regprocedure, 'messaging.receipt_last_send(uuid,uuid)'::regprocedure)),
  '{"jobs.is_live_job(uuid,uuid)": false, "messaging.receipt_facts(uuid,uuid)": false,
    "messaging.receipt_last_send(uuid,uuid)": false}'::jsonb,
  'Given the doors behind it, then no role may call them'
);

select * from finish();
rollback;
