-- B451 acceptance in the database: the mark on an invoice whose email failed for good, the owner's
-- notice and who sees what. The handler and route lines are in apps/api/src/modules/documents.
-- Spec: agent-os/specs/2026-12-23-0321-invoice-email-failed
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- Fixtures

-- Short ids: u('a', '1') a user, 'b' business, 'c' customer, 'd' job type, 'e' job, 'f' role,
-- 'i' invoice. Scenario n has its own customer, job and invoice n.
create function pg_temp.u(kind text, n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8451-' || rpad(to_hex(ascii(kind)), 4, '0') || lpad(n, 8, '0'))::uuid
$$;

-- Lock Pros (1): Olive (1) owns it, Mia (4) sees every job, Ann (2) and Dan (3) are techs.
-- Bob (5) owns Bob Locks (2).
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n::text), '+1555451000' || n, now() from generate_series(1, 5) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555451000' || n, nm
    from unnest(array['1', '2', '3', '4', '5'], array['Olive', 'Ann', 'Dan', 'Mia', 'Bob']) as t(n, nm);
insert into identity.businesses (id, name, phone, time_zone, address_street, address_city,
                                 address_region, address_postal_code, address_country)
  select pg_temp.u('b', n), nm, '+1555451009' || n, 'America/Chicago', '9 Oak St', 'Austin', 'TX', '78701', 'US'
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
  values (pg_temp.u('c', n), pg_temp.u('b', '1'), '+1555452' || lpad(n, 4, '0'), 'Carla Secret',
          coalesce(customer.email, 'carla' || n || '@example.com'), '77 Hidden St', 1)
$$;
-- A draft invoice of job n with one line.
create function pg_temp.draft(n text) returns void language sql as $$
  insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points,
                                  subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.u('i', n), pg_temp.u('b', '1'), pg_temp.u('e', n), 1000 + n::int, 1, 'draft', 0,
          9000, 0, 9000, pg_temp.u('a', '1'));
  insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity, unit_cents, total_cents)
  values (pg_temp.u('b', '1'), pg_temp.u('i', n), 1, 'Rekey cylinder', 2, 4500, 9000)
$$;

-- Every email asked for, in order: ids of one millisecond have no order of their own.
create temp table emails (n text, k int, id uuid, item uuid);
create function pg_temp.note_email(n text) returns void language sql as $$
  insert into emails
  select note_email.n, (select count(*) + 1 from emails e where e.n = note_email.n),
         (q.payload ->> 'emailId')::uuid, q.id
    from platform.queue q
   where q.kind = 'documents.email_invoice' and q.payload ->> 'invoiceId' = pg_temp.u('i', n)::text
     and q.id not in (select e.item from emails e)
$$;
create function pg_temp.email(n text, k int) returns uuid language sql as $$
  select e.id from emails e where e.n = email.n and e.k = email.k
$$;
create function pg_temp.item(n text, k int) returns uuid language sql as $$
  select e.item from emails e where e.n = item.n and e.k = item.k
$$;

create function pg_temp.send(person text, n text, method text default null) returns text
language plpgsql as $$
declare
  answer jsonb := pg_temp.api(person, format('select documents.send_invoice(%L, %L, %L::text)',
                                             pg_temp.u('b', '1'), pg_temp.u('i', n), method));
begin
  perform pg_temp.note_email(n);
  return pg_temp.outcome(answer);
end
$$;
create function pg_temp.resend(person text, n text) returns jsonb language plpgsql as $$
declare
  answer jsonb := pg_temp.api(person, format('select documents.resend_invoice(%L, %L)',
                                             pg_temp.u('b', '1'), pg_temp.u('i', n)));
begin
  perform pg_temp.note_email(n);
  return answer;
end
$$;
-- Scenario n: Ann holds the job, and `sender` sent its invoice.
create function pg_temp.scenario(n text, sender text default '1', method text default null) returns void
language plpgsql as $$
begin
  perform pg_temp.customer(n);
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
  values (pg_temp.u('e', n), pg_temp.u('b', '1'), pg_temp.u('c', n), pg_temp.u('d', '1'),
          '77 Hidden St', pg_temp.u('a', '1'), 'accepted', pg_temp.u('a', '2'));
  perform pg_temp.draft(n);
  if pg_temp.send(sender, n, method) is distinct from 'sent' then
    raise exception 'fixture: invoice % was not sent', n;
  end if;
end
$$;

-- What the queue handler asks once email k of invoice n went out or failed for good.
create function pg_temp.settle(n text, k int, failed boolean, business text default '1') returns text
language sql as $$
  select pg_temp.outcome(pg_temp.api(null, format('select documents.settle_invoice_email(%L, %L, %L, %L)',
    pg_temp.u('b', business), pg_temp.u('i', n), pg_temp.email(n, k), failed)))
$$;
-- The item's try number `try` fails. Answers its new state.
create function pg_temp.fail_try(item uuid, try int) returns text language plpgsql as $$
begin
  update platform.queue q set tries = fail_try.try where q.id = fail_try.item;
  return pg_temp.api(null, format('select to_jsonb(platform.queue_failed(%L, ''down''))', item)) #>> '{}';
end
$$;
-- The items the trigger planned for invoice n.
create function pg_temp.planned(n text) returns int language sql as $$
  select count(*)::int from platform.queue q
   where q.kind = 'documents.invoice_email_failed' and q.payload ->> 'invoiceId' = pg_temp.u('i', n)::text
$$;
create function pg_temp.planned_item(n text) returns text language sql as $$
  select string_agg(concat_ws(' ', q.state, coalesce(q.requested_by::text, 'no requester'),
                              q.run_at <= now(), q.business_id = pg_temp.u('b', '1'),
                              q.payload = jsonb_build_object('invoiceId', pg_temp.u('i', n),
                                                             'emailId', pg_temp.email(n, 1))), ';')
    from platform.queue q
   where q.kind = 'documents.invoice_email_failed' and q.payload ->> 'invoiceId' = pg_temp.u('i', n)::text
$$;

create function pg_temp.saved(n text) returns jsonb language sql as $$
  select to_jsonb(i) from documents.invoices i where i.id = pg_temp.u('i', n)
$$;
-- The mark on the row: 'none', 'now' or 'before' (backdate). now() stands still in one transaction.
create function pg_temp.mark(n text) returns text language sql as $$
  select case (s ->> 'email_failed_at')::timestamptz
           when now() then 'now' when now() - interval '1 hour' then 'before'
           else coalesce(s ->> 'email_failed_at', 'none') end
    from pg_temp.saved(n) s
$$;
create function pg_temp.backdate(n text) returns text language sql as $$
  select pg_temp.run(format('update documents.invoices set email_failed_at = now() - interval ''1 hour''
                              where id = %L', pg_temp.u('i', n)))
$$;
-- Moves updated_at (and the send) an hour back, past the triggers: now() stands still here, so only an
-- old time shows whether a settle moves it.
create function pg_temp.sent_before(n text) returns void language plpgsql as $$
begin
  perform set_config('session_replication_role', 'replica', true);
  update documents.invoices set updated_at = now() - interval '1 hour', sent_at = now() - interval '1 hour'
   where id = pg_temp.u('i', n);
  perform set_config('session_replication_role', 'origin', true);
end
$$;
-- updated_at on the row: 'kept' since sent_before, or 'moved'.
create function pg_temp.touched(n text) returns text language sql as $$
  select case (pg_temp.saved(n) ->> 'updated_at')::timestamptz
           when now() - interval '1 hour' then 'kept' else 'moved' end
$$;
-- The mark in an invoice answer: 'null', 'now', or 'no key' while the answer does not have it.
create function pg_temp.shown(answer jsonb) returns text language sql as $$
  select case when not coalesce(answer -> 'invoice' ? 'email_failed_at', false)
              then coalesce(pg_temp.outcome(answer) || ' ', '') || 'no key'
              when answer -> 'invoice' ->> 'email_failed_at' is null then 'null'
              when (answer -> 'invoice' ->> 'email_failed_at')::timestamptz = now() then 'now'
              else 'other' end
$$;
create function pg_temp.reads(person text, n text, business text default '1') returns jsonb language sql as $$
  select pg_temp.api(person, format('select documents.invoice(%L, %L)', pg_temp.u('b', business), pg_temp.u('i', n)))
$$;

-- Who has how many notices of job n, by name.
create function pg_temp.told(n text) returns text language sql as $$
  select coalesce(string_agg(t.name || ' ' || t.times, ',' order by t.name), 'nobody')
    from (select u.name, count(*) as times
            from messaging.notifications x join identity.users u on u.id = x.user_id
           where x.job_id = pg_temp.u('e', n) and x.category = 'invoice_email_failed'
           group by u.name) t
$$;
-- Whose push of job n waits in the outbox, by name.
create function pg_temp.pushed(n text) returns text language sql as $$
  select coalesce(string_agg(u.name, ',' order by u.name), 'nobody')
    from platform.outbox o join identity.users u on u.id::text = o.payload ->> 'userId'
   where o.name = 'NotificationSaved' and o.payload ->> 'jobId' = pg_temp.u('e', n)::text
     and o.payload ->> 'category' = 'invoice_email_failed'
$$;

-- The mark

select pg_temp.scenario('1');
create temp table tries (try int, state text, planned int);
do $$
begin
  for n in 1..5 loop
    insert into tries values (n, pg_temp.fail_try(pg_temp.item('1', 1), n), null);
    update tries set planned = pg_temp.planned('1') where try = n;
  end loop;
end
$$;
select is(
  (select array_agg(state || ' ' || planned order by try) from tries) || pg_temp.planned_item('1'),
  array['waiting 0', 'waiting 0', 'waiting 0', 'waiting 0', 'parked 1', 'waiting no requester t t t'],
  'Given a sent invoice, when its email item fails the 5th time in `queue_failed`, then one `documents.invoice_email_failed` item is planned with the invoice and email ids only; the first 4 failures plan none'
);

select pg_temp.scenario('2');
update platform.queue set tries = 5, run_at = now() - interval '1 minute' where id = pg_temp.item('2', 1);
create temp table claimed as
  select pg_temp.api(null, 'select to_jsonb(count(*)) from platform.claim_queue(100)') as items;
select is(
  array[(select state from platform.queue where id = pg_temp.item('2', 1)), pg_temp.planned_item('2')],
  array['parked', 'waiting no requester t t t'],
  'Given an email item whose lease ran out on the 5th try, when `claim_queue` parks it, then the same item is planned'
);

-- The other kind has the same payload, so only its kind keeps it out. The email's own item is the check
-- that the trigger is there.
select pg_temp.scenario('3');
create temp table other_kind as select platform.uuid_v7() as id;
insert into platform.queue (id, business_id, kind, payload)
  select o.id, pg_temp.u('b', '1'), 'messaging.job_added',
         jsonb_build_object('jobId', pg_temp.u('e', '3'), 'invoiceId', pg_temp.u('i', '3'),
                            'emailId', pg_temp.email('3', 1))
    from other_kind o;
create temp table other_parked as select pg_temp.fail_try(id, 5) as state from other_kind;
alter table other_parked add column planned int;
update other_parked set planned = pg_temp.planned('3');
create temp table email_parked as select pg_temp.fail_try(pg_temp.item('3', 1), 5) as state;
select is(
  (select array[o.state, o.planned::text, e.state, pg_temp.planned('3')::text] from other_parked o, email_parked e),
  array['parked', '0', 'parked', '1'],
  'Given a parked item of another kind, when it is parked, then nothing is planned'
);

select pg_temp.scenario('4');
select pg_temp.scenario('5', method => 'cash');
create temp table frozen as
  select n, pg_temp.saved(n) - array['email_failed_at', 'updated_at'] as before
    from unnest(array['4', '5']) n;
create temp table failed_once as select n, pg_temp.settle(n, 1, true) as outcome from unnest(array['4', '5']) n;
select is(
  (select array_agg(concat_ws(' ', f.before ->> 'status', o.outcome, pg_temp.mark(f.n),
                              pg_temp.saved(f.n) - array['email_failed_at', 'updated_at'] = f.before) order by f.n)
     from frozen f join failed_once o using (n))
  || pg_temp.run(format('update documents.invoices set email_failed_at = null, note = ''y'' where id = %L',
                        pg_temp.u('i', '4'))),
  array['sent failed now t', 'paid failed now t', '23514'],
  'Given a sent or a paid invoice, when its newest email is settled as failed, then `email_failed_at` is set and nothing else on the frozen invoice changes'
);

select pg_temp.scenario('31');
select pg_temp.sent_before('31');
create temp table quietly as select pg_temp.settle('31', 1, true) as failed;
alter table quietly add column after_set text, add column cleared text, add column after_clear text, add column paid text;
update quietly set after_set = pg_temp.touched('31');
update quietly set cleared = pg_temp.settle('31', 1, false);
update quietly set after_clear = pg_temp.touched('31');
update quietly set paid = pg_temp.run(format(
  'update documents.invoices set status = ''paid'', paid_at = now(), paid_by = %L, payment_method = ''cash'' where id = %L',
  pg_temp.u('a', '1'), pg_temp.u('i', '31')));
select is(
  (select array[failed, after_set, cleared, after_clear, paid, pg_temp.touched('31')] from quietly),
  array['failed', 'kept', 'cleared', 'kept', 'ok', 'moved'],
  'Given a sent invoice, when the mark is set or cleared by settling, then `updated_at` stays, and any other change still moves it'
);

select pg_temp.scenario('6');
select pg_temp.resend('1', '6');
create temp table older as select pg_temp.settle('6', 1, true) as failed;
alter table older add column mark text, add column told text, add column newest text, add column sent text;
update older set mark = pg_temp.mark('6'), told = pg_temp.told('6');
update older set newest = pg_temp.settle('6', 2, true);
update older set sent = pg_temp.settle('6', 1, false);
select is(
  (select array[failed, mark, told, newest, sent, pg_temp.mark('6'), pg_temp.told('6')] from older),
  array['unchanged', 'none', 'nobody', 'failed', 'unchanged', 'now', 'Mia 1,Olive 1'],
  'Given a resend was asked for after it, when the older email is settled as failed or as sent, then the invoice does not change and nobody is told'
);

select pg_temp.scenario('7');
create temp table from_before as
  select pg_temp.run(format('update documents.invoices set last_email_id = null where id = %L',
                            pg_temp.u('i', '7'))) as emptied;
alter table from_before add column settled text;
update from_before set settled = pg_temp.settle('7', 1, true);
select is(
  (select array[emptied, settled, pg_temp.mark('7')] from from_before),
  array['ok', 'failed', 'now'],
  'Given an invoice emailed before this shipped (no `last_email_id`), when its email is settled as failed, then it is marked'
);

select pg_temp.scenario('8');
select pg_temp.scenario('9');
update documents.invoices set status = 'replaced' where id = pg_temp.u('i', '8');
update jobs.jobs set status = 'canceled' where id = pg_temp.u('e', '9');
create temp table erased as
  select pg_temp.outcome(pg_temp.api('1', format('select customers.erase(%L, %L)', pg_temp.u('b', '1'),
                                                 pg_temp.u('c', '9')))) as outcome;
create temp table not_marked as select n, pg_temp.settle(n, 1, true) as outcome from unnest(array['8', '9']) n;
select is(
  (select array_agg(concat_ws(' ', outcome, pg_temp.mark(n), pg_temp.told(n)) order by n) from not_marked)
    || (select outcome from erased),
  array['unchanged none nobody', 'unchanged none nobody', 'erased'],
  'Given an invoice that was replaced, or whose customer was erased, when its email is settled as failed, then it is not marked and nobody is told'
);

select pg_temp.scenario('32');
create temp table replaced_after as select pg_temp.settle('32', 1, true) as settled;
alter table replaced_after add column before text;
update replaced_after set before = pg_temp.shown(pg_temp.reads('1', '32'));
update documents.invoices set status = 'replaced' where id = pg_temp.u('i', '32');
select is(
  (select array[settled, before, pg_temp.shown(pg_temp.reads('1', '32'))] from replaced_after),
  array['failed', 'now', 'null'],
  'Given a failed email, when the invoice is replaced by a new version, then the old version answers null'
);

select pg_temp.scenario('10');
create temp table cleared as select pg_temp.settle('10', 1, true) as failed;
alter table cleared add column mark text, add column answer jsonb;
update cleared set mark = pg_temp.mark('10');
update cleared set answer = pg_temp.resend('1', '10');
select is(
  (select array[failed, mark, pg_temp.outcome(answer), pg_temp.shown(answer), pg_temp.mark('10'),
                (pg_temp.saved('10') ->> 'last_email_id' = pg_temp.email('10', 2)::text)::text] from cleared),
  array['failed', 'now', 'resent', 'null', 'none', 'true'],
  'Given a failed email, when a person resends, then the mark is null in the answer and on the row, and the new email is the newest'
);

-- The email's item is parked and its planned item ran.
create function pg_temp.park(n text) returns text language plpgsql as $$
begin
  perform pg_temp.fail_try(pg_temp.item(n, 1), 5);
  return pg_temp.settle(n, 1, true);
end
$$;
create function pg_temp.rerun(n text) returns text language sql as $$
  select platform.rerun_queue_item(pg_temp.item(n, 1))::text
$$;
select pg_temp.scenario('11');
create temp table works_after as select pg_temp.park('11') as parked;
alter table works_after add column mark text, add column rerun text, add column settled text;
update works_after set mark = pg_temp.mark('11'), rerun = pg_temp.rerun('11');
update works_after set settled = pg_temp.settle('11', 1, false);
select is(
  (select array[parked, mark, rerun, settled, pg_temp.mark('11')] from works_after),
  array['failed', 'now', 'true', 'cleared', 'none'],
  'Given a failed email, when its parked item is rerun by ops and settled as sent, then the mark is cleared'
);

select pg_temp.scenario('12');
create temp table fails_again as select pg_temp.park('12') as parked;
alter table fails_again add column backdated text, add column rerun text, add column again text;
update fails_again set backdated = pg_temp.backdate('12'), rerun = pg_temp.rerun('12');
update fails_again set again = pg_temp.park('12');
select is(
  (select array[parked, backdated, rerun, again, pg_temp.mark('12'), pg_temp.planned('12')::text] from fails_again),
  array['failed', 'ok', 'true', 'unchanged', 'before', '2'],
  'Given a failed email, when its item is rerun and parked again, then the mark keeps its first time'
);

select pg_temp.scenario('13');
create temp table cleaned as select pg_temp.park('13') as parked;
update platform.queue set run_at = now() - interval '31 days' where id = pg_temp.item('13', 1);
alter table cleaned add column cleanup text;
update cleaned set cleanup = pg_temp.run('select platform.clean_outbox_and_queue()');
select is(
  (select array[parked, cleanup,
                (select count(*)::text from platform.queue where id = pg_temp.item('13', 1)),
                pg_temp.mark('13')] from cleaned),
  array['failed', 'ok', '0', 'now'],
  'Given a failed email, when the parked item is deleted after 30 days, then the mark stays'
);

select pg_temp.scenario('14');
create function pg_temp.version_of(n text) returns text language sql as $$
  select i.ctid::text || ' ' || i.xmin::text || ' ' || i.cmin::text from documents.invoices i where i.id = pg_temp.u('i', n)
$$;
create temp table first_try as select pg_temp.version_of('14') as before;
alter table first_try add column settled text;
update first_try set settled = pg_temp.settle('14', 1, false);
select is(
  (select array[settled, (pg_temp.version_of('14') = before)::text] from first_try),
  array['unchanged', 'true'],
  'Given an email that went out at the first try, when it is settled as sent, then the invoice row is not written'
);

-- The owner's notice

-- Olive sent 15, Ann (the tech) sent 16.
select pg_temp.scenario('15');
select pg_temp.scenario('16', sender => '2');
create temp table told_all as select n, pg_temp.settle(n, 1, true) as outcome from unnest(array['15', '16']) n;
select is(
  (select array_agg(outcome || ' ' || pg_temp.told(n) order by n) from told_all),
  array['failed Mia 1,Olive 1', 'failed Mia 1,Olive 1'],
  'Given a business with an owner and a tech, when an invoice email fails, then each `job.view_all` holder gets one `invoice_email_failed` notice with the job, also the one who sent it, and the tech gets none'
);

select pg_temp.scenario('17');
create temp table twice as select pg_temp.settle('17', 1, true) as first;
alter table twice add column second text, add column rerun text;
update twice set second = pg_temp.settle('17', 1, true);
update twice set rerun = pg_temp.park('17');
select is(
  (select array[first, second, rerun, pg_temp.told('17'), pg_temp.pushed('17')] from twice),
  array['failed', 'unchanged', 'unchanged', 'Mia 1,Olive 1', 'Mia,Olive'],
  'Given a failed email, when it is settled as failed again (a second run or a rerun), then no second notice is written'
);

select pg_temp.scenario('18');
create temp table resend_fails as select pg_temp.settle('18', 1, true) as first;
select pg_temp.resend('1', '18');
alter table resend_fails add column second text;
update resend_fails set second = pg_temp.settle('18', 2, true);
select is(
  (select array[first, second, pg_temp.told('18')] from resend_fails),
  array['failed', 'failed', 'Mia 2,Olive 2'],
  'Given a failed email, when a resend fails too, then one more notice is written'
);

select pg_temp.scenario('19');
create function pg_temp.switch(enabled boolean) returns text language sql as $$
  select pg_temp.outcome(pg_temp.api('1', format('select messaging.set_setting(%L, ''invoice_email_failed'', %L)',
                                                 pg_temp.u('b', '1'), enabled)))
$$;
create temp table switched as select pg_temp.switch(false) as off;
alter table switched add column settled text, add column back_on text;
update switched set settled = pg_temp.settle('19', 1, true);
update switched set back_on = pg_temp.switch(true);
select is(
  (select array[off, settled, pg_temp.told('19'), pg_temp.mark('19'), back_on] from switched),
  array['ok', 'failed', 'Mia 1', 'now', 'ok'],
  'Given an owner who turned the category off, when an email fails, then they get no notice and the mark is still set'
);

-- The notice, the queue item and the push event of one failure, before Olive's quiet hours start.
select pg_temp.scenario('20');
create temp table made as select pg_temp.park('20') as parked;
create function pg_temp.told_rows(n text) returns table (source text, row_text text) language sql as $$
  select 'notice', to_jsonb(x)::text from messaging.notifications x
   where x.job_id = pg_temp.u('e', n) and x.category = 'invoice_email_failed'
  union all
  select 'list', l::text
    from jsonb_array_elements(pg_temp.api('1', 'select messaging.notifications_page(null, null, null, 100)')
                              -> 'notifications') l
   where l ->> 'job_id' = pg_temp.u('e', n)::text and l ->> 'category' = 'invoice_email_failed'
  union all
  select 'queue', to_jsonb(q)::text from platform.queue q
   where q.kind = 'documents.invoice_email_failed' and q.payload ->> 'invoiceId' = pg_temp.u('i', n)::text
  union all
  select 'push', to_jsonb(o)::text from platform.outbox o
   where o.name = 'NotificationSaved' and o.payload ->> 'jobId' = pg_temp.u('e', n)::text
$$;
create temp table told_text as select * from pg_temp.told_rows('20');

select pg_temp.scenario('21');
create temp table quiet as
  select pg_temp.api('1', format('select messaging.set_quiet_hours(%L, %L, %L)', pg_temp.u('b', '1'),
                                 (now() at time zone 'America/Chicago')::time - interval '90 minutes',
                                 (now() at time zone 'America/Chicago')::time + interval '450 minutes')) ->> 'outcome' as saved;
alter table quiet add column settled text;
update quiet set settled = pg_temp.settle('21', 1, true);
select is(
  (select array[saved, settled, pg_temp.told('21'), pg_temp.pushed('21')] from quiet),
  array['ok', 'failed', 'Mia 1,Olive 1', 'Mia'],
  'Given an owner in quiet hours, when an email fails, then the notice is saved and no push is queued'
);

select is(
  (select array_agg(t.source || ' ' || t.rows || ' ' || t.personal order by t.source)
     from (select source, count(*) as rows,
                  count(*) filter (where row_text ~* 'carla|secret|hidden|5554520020|example\.com') as personal
             from told_text group by source) t),
  array['list 1 0', 'notice 2 0', 'push 2 0', 'queue 1 0'],
  'Given a failed email, when the notice, the queue item and the push event are read, then none holds the customer''s name, address, phone or email'
);

-- Permissions

select pg_temp.scenario('22', sender => '2');
create temp table tech_reads as select pg_temp.settle('22', 1, true) as settled;
alter table tech_reads add column open jsonb, add column closed jsonb;
update tech_reads set open = pg_temp.reads('2', '22');
update jobs.jobs set status = 'on_the_way' where id = pg_temp.u('e', '22');
update jobs.jobs set status = 'arrived' where id = pg_temp.u('e', '22');
update jobs.jobs set status = 'done' where id = pg_temp.u('e', '22');
update tech_reads set closed = pg_temp.reads('2', '22');
select is(
  (select array[settled, pg_temp.shown(open), open -> 'invoice' ->> 'sent_to', pg_temp.shown(closed),
                closed -> 'invoice' ->> 'sent_to', (select status from jobs.jobs where id = pg_temp.u('e', '22'))]
     from tech_reads),
  array['failed', 'now', null, 'now', null, 'done'],
  'Given a tech who sent their own job''s invoice, when its email failed, then they read `email_failed_at` on it, before and after the close, and never `sent_to`'
);

-- Ann adds job n and types `email`; `sender` sends its invoice an hour ago. `known`: the business had
-- customer n, with another email unless Ann typed the same.
create function pg_temp.added(n text, email text, sender text, known boolean default true) returns void
language plpgsql as $$
begin
  if known then
    perform pg_temp.customer(n);
  end if;
  if pg_temp.outcome(pg_temp.api('2', format(
       'select jobs.add_own_job(new_id => %L, business => %L, customer_phone => %L, customer_name => %L,
          customer_email => %L, job_address => %L, job_type => %L, scheduled => null, quoted_cents => null,
          job_notes => null, fields => ''{}'', allow_open_job => true, place => null)',
       pg_temp.u('e', n), pg_temp.u('b', '1'), '+1555452' || lpad(n, 4, '0'), 'Typed', email, '1 Typed St',
       pg_temp.u('d', '1')))) is distinct from 'created' then
    raise exception 'fixture: job % was not added', n;
  end if;
  perform pg_temp.draft(n);
  if pg_temp.send(sender, n) is distinct from 'sent' then
    raise exception 'fixture: invoice % was not sent', n;
  end if;
  perform pg_temp.sent_before(n);
end
$$;
select pg_temp.added('23', 'other@example.com', '2');
select pg_temp.added('24', null, '1');
select pg_temp.added('25', 'Carla25@Example.com', '2');
create temp table added as select n, pg_temp.settle(n, 1, true) as settled from unnest(array['23', '24', '25']) n;
select is(
  (select array_agg(concat_ws(' ', settled, pg_temp.shown(pg_temp.reads('2', n)),
                              pg_temp.shown(pg_temp.reads('1', n))) order by n) from added),
  array['failed null now', 'failed null now', 'failed null now'],
  'Given a tech who added the job and typed another email than the saved one, none or the same, when the invoice email failed, then they read null and the owner reads the time'
);

-- 33 is a new customer, so the bad email is saved and fails. 34 and 35 were known: the invoice goes to
-- the saved email, which works for 34 and fails for 35.
select pg_temp.added('33', 'bad@example.com', '2', known => false);
select pg_temp.added('34', 'bad@example.com', '2');
select pg_temp.added('35', 'bad@example.com', '2');
create temp table compared as
  select n, pg_temp.settle(n, 1, n <> '34') as settled from unnest(array['33', '34', '35']) n;
alter table compared add column answer jsonb;
update compared set answer = pg_temp.reads('2', n);
select is(
  (select array_agg(concat_ws(' ', c.settled, c.answer ->> 'outcome', pg_temp.saved(c.n) ->> 'sent_to',
                              (c.answer -> 'invoice') - array['id', 'job_id', 'number']
                                = (first.answer -> 'invoice') - array['id', 'job_id', 'number']) order by c.n)
     from compared c, compared first where first.n = '33'),
  array['failed found bad@example.com t', 'unchanged found carla34@example.com t', 'failed found carla35@example.com t'],
  'Given a tech who typed the same bad email for a new and a known customer, when the emails are settled, then the whole invoice answer is the same but for its ids and number'
);

-- B591: the owner cancels them. The rows keep the marks (33 and 35 failed) and each PDF is there.
insert into storage.objects (bucket_id, name)
  select 'invoices', pg_temp.u('b', '1') || '/' || pg_temp.u('i', n) || '.pdf' from unnest(array['33', '34', '35']) n;
create function pg_temp.pdf(person text, n text) returns text language sql as $$
  select pg_temp.outcome(pg_temp.api(person, format('select documents.invoice_pdf(%L, %L)', pg_temp.u('b', '1'), pg_temp.u('i', n))))
$$;
create temp table canceled_added as
  select c.n, pg_temp.outcome(pg_temp.api('1', format('select documents.cancel_invoice(%L, %L, %L)', pg_temp.u('b', '1'),
           pg_temp.u('i', c.n), date_trunc('milliseconds', (pg_temp.saved(c.n) ->> 'updated_at')::timestamptz)))) as canceled
    from compared c;
alter table canceled_added add column answer jsonb;
update canceled_added set answer = pg_temp.reads('2', n);
select is(
  (select array_agg(concat_ws(' ', c.canceled, c.answer -> 'invoice' ->> 'canceled_at' is not null, pg_temp.mark(c.n),
                              pg_temp.shown(c.answer), c.answer -> 'invoice' -> 'email_waits_until',
                              c.answer -> 'invoice' -> 'sent_to', pg_temp.pdf('2', c.n), pg_temp.pdf('1', c.n),
                              (c.answer -> 'invoice') - array['id', 'job_id', 'number']
                                = (first.answer -> 'invoice') - array['id', 'job_id', 'number']) order by c.n)
     from canceled_added c, canceled_added first where first.n = '33'),
  array['canceled t now null null null not_found ready t', 'canceled t none null null null not_found ready t',
        'canceled t now null null null not_found ready t'],
  'Given a tech who added the job, when its invoice is canceled, then they read null marks and no sent_to, its PDF is not_found, and the answer is the same for a new and a known customer'
);

select pg_temp.scenario('26');
create temp table erased_after as select pg_temp.settle('26', 1, true) as settled;
alter table erased_after add column before text, add column erased text;
update erased_after set before = pg_temp.shown(pg_temp.reads('1', '26'));
update jobs.jobs set status = 'canceled' where id = pg_temp.u('e', '26');
update erased_after set erased = pg_temp.outcome(pg_temp.api('1',
  format('select customers.erase(%L, %L)', pg_temp.u('b', '1'), pg_temp.u('c', '26'))));
select is(
  (select array[settled, before, erased, pg_temp.shown(pg_temp.reads('1', '26'))] from erased_after),
  array['failed', 'now', 'erased', 'null'],
  'Given a customer erased after the failure, when the invoice is read, then `email_failed_at` is null'
);

-- Ann holds job 27; Dan is another tech. Olive's read shows the invoice is there.
select pg_temp.scenario('27');
create temp table others as select pg_temp.settle('27', 1, true) as settled;
select is(
  (select array[settled, pg_temp.shown(pg_temp.reads('1', '27')), pg_temp.outcome(pg_temp.reads('3', '27')),
                pg_temp.outcome(pg_temp.reads('5', '27')), pg_temp.outcome(pg_temp.reads('5', '27', '2')),
                (select count(*)::text from messaging.notifications where business_id = pg_temp.u('b', '2'))]
     from others),
  array['failed', 'now', 'not_found', 'not_found', 'not_found', '0'],
  'Given a tech of another job, or an owner of another business, when they ask for the failed invoice, then they get not_found, and business B gets no notice'
);

select pg_temp.scenario('28');
create temp table wrong_business as select pg_temp.settle('28', 1, true, business => '2') as wrong;
alter table wrong_business add column mark text, add column told text, add column own text;
update wrong_business set mark = pg_temp.mark('28'), told = pg_temp.told('28');
update wrong_business set own = pg_temp.settle('28', 1, true);
select is(
  (select array[wrong, mark, told, own, pg_temp.mark('28')] from wrong_business),
  array['unchanged', 'none', 'nobody', 'failed', 'now'],
  'Given an invoice id with the wrong business, when it is settled, then nothing changes'
);

create function pg_temp.may(function_name text) returns text language sql as $$
  select coalesce(string_agg(r, ',' order by r), 'nobody')
    from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r
   where has_function_privilege(r, to_regprocedure(function_name), 'execute')
$$;
select is(
  array[
    pg_temp.outcome(pg_temp.api('1', format('select documents.settle_invoice_email(%L, %L, %L, true)',
      pg_temp.u('b', '1'), pg_temp.u('i', '28'), pg_temp.email('28', 1)))),
    pg_temp.may('documents.settle_invoice_email(uuid,uuid,uuid,boolean)'),
    (to_regprocedure('messaging.notify_invoice_email_failed(uuid,uuid)') is not null)::text,
    pg_temp.may('messaging.notify_invoice_email_failed(uuid,uuid)')],
  array['42501', 'jovi_api', 'true', 'nobody'],
  'Given a signed-in caller, when they run `settle_invoice_email`, then it is refused (42501); anon, authenticated and service_role have no grant on it or on the notice door'
);

-- The trigger plans this kind (scenario 1), and still no person can.
select is(
  array[
    pg_temp.planned('1')::text,
    pg_temp.outcome(pg_temp.api('1', format(
      'select to_jsonb(platform.enqueue(%L, ''documents.invoice_email_failed'', %L))', pg_temp.u('b', '1'),
      jsonb_build_object('invoiceId', pg_temp.u('i', '1'), 'emailId', pg_temp.email('1', 1))))),
    pg_temp.planned('1')::text],
  array['1', '42501', '1'],
  'Given a member, when they enqueue `documents.invoice_email_failed` with `platform.enqueue`, then it is refused'
);

select * from finish();
rollback;
