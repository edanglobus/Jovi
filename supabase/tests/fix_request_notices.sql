-- B197 acceptance: a tech's ask for a fix notifies the people who can fix it, and the correction
-- that answers the ask notifies the tech.
-- Spec: agent-os/specs/2026-12-15-2200-fix-request-notices
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann and Dan are its techs; Fay is
-- a senior tech who may also change amounts after close; Eve dispatches (job.assign, no
-- job.change_amount_after_close). Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000b19a0', '+15550019710', now()),
  ('00000000-0000-0000-0000-0000000b19a1', '+15550019711', now()),
  ('00000000-0000-0000-0000-0000000b19a3', '+15550019713', now()),
  ('00000000-0000-0000-0000-0000000b19a4', '+15550019714', now()),
  ('00000000-0000-0000-0000-0000000b19a7', '+15550019717', now()),
  ('00000000-0000-0000-0000-0000000b19b0', '+15550019720', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000b19a0', '+15550019710', 'Olive'),
  ('00000000-0000-0000-0000-0000000b19a1', '+15550019711', 'Ann'),
  ('00000000-0000-0000-0000-0000000b19a3', '+15550019713', 'Dan'),
  ('00000000-0000-0000-0000-0000000b19a4', '+15550019714', 'Eve'),
  ('00000000-0000-0000-0000-0000000b19a7', '+15550019717', 'Fay'),
  ('00000000-0000-0000-0000-0000000b19b0', '+15550019720', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-0000000b190a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-0000000b190b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000b19ad', '00000000-0000-0000-0000-0000000b190a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000b19ae', '00000000-0000-0000-0000-0000000b190a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000b19af', '00000000-0000-0000-0000-0000000b190a', 'dispatcher', 'Dispatcher'),
  ('00000000-0000-0000-0000-0000000b19ac', '00000000-0000-0000-0000-0000000b190a', 'senior_tech', 'Senior tech'),
  ('00000000-0000-0000-0000-0000000b19bd', '00000000-0000-0000-0000-0000000b190b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-0000000b190a'::uuid, '00000000-0000-0000-0000-0000000b19ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-0000000b190b', '00000000-0000-0000-0000-0000000b19bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-0000000b190a', '00000000-0000-0000-0000-0000000b19ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-0000000b190a', '00000000-0000-0000-0000-0000000b19ac', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own',
                      'job.change_amount_after_close']) k
  union all
  select '00000000-0000-0000-0000-0000000b190a', '00000000-0000-0000-0000-0000000b19af', k
    from unnest(array['job.assign', 'job.view_all']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-0000000b190a', '00000000-0000-0000-0000-0000000b19a0', '00000000-0000-0000-0000-0000000b19ad', null),
  ('00000000-0000-0000-0000-0000000b190a', '00000000-0000-0000-0000-0000000b19a1', '00000000-0000-0000-0000-0000000b19ae', 30),
  ('00000000-0000-0000-0000-0000000b190a', '00000000-0000-0000-0000-0000000b19a3', '00000000-0000-0000-0000-0000000b19ae', 30),
  ('00000000-0000-0000-0000-0000000b190a', '00000000-0000-0000-0000-0000000b19a4', '00000000-0000-0000-0000-0000000b19af', null),
  ('00000000-0000-0000-0000-0000000b190a', '00000000-0000-0000-0000-0000000b19a7', '00000000-0000-0000-0000-0000000b19ac', 30),
  ('00000000-0000-0000-0000-0000000b190b', '00000000-0000-0000-0000-0000000b19b0', '00000000-0000-0000-0000-0000000b19bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000b19e1', '00000000-0000-0000-0000-0000000b190a', 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000b19f1', '00000000-0000-0000-0000-0000000b190a', '+15551119700', 'Carla', '1 Main St', 7);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000b19' || n)::uuid, '00000000-0000-0000-0000-0000000b190a',
         '00000000-0000-0000-0000-0000000b19f1', '00000000-0000-0000-0000-0000000b19e1', '1 Main St',
         '00000000-0000-0000-0000-0000000b19a0'
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9']) n;

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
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

-- Runs a call that answers jsonb; a failure answers {error: sqlstate} and rolls back only itself.
create function pg_temp.try(statement text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute statement into answer;
  return coalesce(answer, 'null'::jsonb);
exception when others then
  return jsonb_build_object('error', sqlstate, 'message', sqlerrm);
end
$$;

-- Reads as a signed-in user (RLS applies), then goes back to the owner.
create function pg_temp.seen_by(person uuid, statement text) returns text language plpgsql as $$
declare
  answer text;
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    execute statement into answer;
  exception when others then
    answer := 'error ' || sqlstate;
  end;
  reset role;
  return answer;
end
$$;

create function pg_temp.job(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000b19' || n)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b190a'::uuid $$;
create function pg_temp.olive() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b19a0'::uuid $$;
create function pg_temp.ann() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b19a1'::uuid $$;
create function pg_temp.dan() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b19a3'::uuid $$;
create function pg_temp.eve() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b19a4'::uuid $$;
create function pg_temp.fay() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b19a7'::uuid $$;
create function pg_temp.bob() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b19b0'::uuid $$;

-- The database owner walks a job along legal moves.
create function pg_temp.walk(n text, tech uuid, statuses text[]) returns void language plpgsql as $$
declare
  s text;
begin
  update jobs.jobs set tech_id = tech where id = pg_temp.job(n);
  foreach s in array statuses loop
    update jobs.jobs set status = s where id = pg_temp.job(n);
  end loop;
end
$$;

-- Money as the API sends it on close: card to the business, no parts, 30%.
create function pg_temp.card(amount bigint) returns jsonb language sql as $$
  select jsonb_build_object(
    'amount_cents', amount, 'parts', '[]'::jsonb, 'payment_method', 'card', 'paid_to', 'business',
    'tech_percent', 30, 'tech_share_cents', amount * 30 / 100,
    'business_share_cents', amount - amount * 30 / 100, 'balance_change_cents', amount * 30 / 100)
$$;

-- The caller's correction of a card job at 30%.
create function pg_temp.correct(n text, amount bigint) returns jsonb language sql as $$
  select jobs.correct_amount(pg_temp.key_pro(), pg_temp.job(n),
    jsonb_build_object('amount_cents', amount, 'tech_share_cents', amount * 30 / 100,
                       'business_share_cents', amount - amount * 30 / 100,
                       'balance_change_cents', amount * 30 / 100,
                       'reason', 'Price fixed'))
$$;

-- The caller's ask; answers the outcome or 'error <sqlstate>'.
create function pg_temp.ask(n text) returns text language plpgsql as $$
declare
  answer jsonb := pg_temp.try(format('select ledger.ask_fix(%L, %L, %L, null)',
                                     pg_temp.key_pro(), pg_temp.job(n), 'wrong_price'));
begin
  return coalesce(answer ->> 'outcome', 'error ' || (answer ->> 'error'));
end
$$;

create function pg_temp.set_setting(category text, enabled boolean) returns jsonb language sql as $$
  select pg_temp.try(format('select messaging.set_setting(%L, %L, %L)', pg_temp.key_pro(), category, enabled))
$$;

-- Reads as the database owner, for checks while running as the API.
create function pg_temp.notices(n text, person uuid, kind text) returns integer
language sql security definer as $$
  select count(*)::integer from messaging.notifications x
   where x.job_id = pg_temp.job(n) and x.user_id = person and x.category = kind
$$;
create function pg_temp.all_notices(n text, kind text) returns integer
language sql security definer as $$
  select count(*)::integer from messaging.notifications x
   where x.job_id = pg_temp.job(n) and x.category = kind
$$;
create function pg_temp.pushes(n text, person uuid, kind text) returns integer
language sql security definer as $$
  select count(*)::integer from platform.outbox o
    join messaging.notifications x on x.id = (o.payload ->> 'notificationId')::uuid
   where o.name = 'NotificationSaved' and x.job_id = pg_temp.job(n) and x.user_id = person
     and x.category = kind
$$;
create function pg_temp.push_rows(n text, person uuid, kind text) returns jsonb
language sql security definer as $$
  select jsonb_agg(o.payload - 'notificationId' || jsonb_build_object('matches', (o.payload ->> 'notificationId')::uuid = x.id))
    from platform.outbox o
    join messaging.notifications x on x.id = (o.payload ->> 'notificationId')::uuid
   where o.name = 'NotificationSaved' and x.job_id = pg_temp.job(n) and x.user_id = person
     and x.category = kind
$$;
create function pg_temp.open_asks(n text) returns integer language sql security definer as $$
  select count(*)::integer from ledger.fix_requests f where f.job_id = pg_temp.job(n) and f.answered_at is null
$$;

-- Key Pro's wall clock now, to the minute, for a quiet-hours window around it.
create function pg_temp.local_now() returns time language sql as $$
  select date_trunc('minute', now() at time zone 'America/New_York')::time
$$;

-- Ann's jobs, $100 each, all done but c3 (accepted). Fay's c2 done. Dan's c8 done. None urgent.
select pg_temp.walk(n, pg_temp.ann(), array['accepted', 'on_the_way', 'arrived'])
  from unnest(array['c1', 'c4', 'c5', 'c6', 'c7', 'c9']) n;
select pg_temp.walk('c3', pg_temp.ann(), array['accepted']);
select pg_temp.walk('c2', pg_temp.fay(), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('c8', pg_temp.dan(), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.as_caller(pg_temp.ann());
select jobs.close_job(pg_temp.key_pro(), pg_temp.job(n), 'done', pg_temp.card(10000), null)
  from unnest(array['c1', 'c4', 'c5', 'c6', 'c7', 'c9']) n;
select pg_temp.as_caller(pg_temp.fay());
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c2'), 'done', pg_temp.card(10000), null);
select pg_temp.as_caller(pg_temp.dan());
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c8'), 'done', pg_temp.card(10000), null);

-- Asking

select pg_temp.as_caller(pg_temp.ann());
create temp table c1_ask as select pg_temp.ask('c1') as outcome;
select pg_temp.as_owner();
select results_eq(
  $$values ((select outcome from c1_ask)),
           (pg_temp.notices('c1', pg_temp.olive(), 'fix_requested')::text),
           (pg_temp.notices('c1', pg_temp.fay(), 'fix_requested')::text),
           (pg_temp.notices('c1', pg_temp.eve(), 'fix_requested')::text),
           (pg_temp.notices('c1', pg_temp.ann(), 'fix_requested')::text)$$,
  $$values ('asked'), ('1'), ('1'), ('0'), ('0')$$,
  'Given a tech''s done job, when the tech asks for a fix, then each person with `job.change_amount_after_close` in the business gets one `fix_requested` notification for that job, and the tech gets none'
);

select pg_temp.as_caller(pg_temp.fay());
create temp table c2_ask as select pg_temp.ask('c2') as outcome;
select pg_temp.as_owner();
select results_eq(
  $$values ((select outcome from c2_ask)),
           (pg_temp.notices('c2', pg_temp.fay(), 'fix_requested')::text),
           (pg_temp.notices('c2', pg_temp.olive(), 'fix_requested')::text)$$,
  $$values ('asked'), ('0'), ('1')$$,
  'Given a tech who also holds `job.change_amount_after_close`, when they ask for a fix, then they get no `fix_requested` for their own ask and the owner gets one'
);

select pg_temp.as_caller(pg_temp.ann());
create temp table c1_again as select pg_temp.ask('c1') as outcome;
select pg_temp.as_owner();
select results_eq(
  $$values ((select outcome from c1_again)),
           (pg_temp.notices('c1', pg_temp.olive(), 'fix_requested')::text),
           (pg_temp.all_notices('c1', 'fix_requested')::text)$$,
  $$values ('fix_already_asked'), ('1'), ('2')$$,
  'Given an open ask, when the tech asks again for the same job (`fix_already_asked`), then no second `fix_requested` is written'
);

select pg_temp.as_caller(pg_temp.ann());
create temp table refused as select pg_temp.ask('c3') as not_done, pg_temp.ask('c8') as other_tech;
select pg_temp.as_owner();
select results_eq(
  $$values ((select not_done from refused)), ((select other_tech from refused)),
           (pg_temp.all_notices('c3', 'fix_requested')::text),
           (pg_temp.all_notices('c8', 'fix_requested')::text),
           (pg_temp.notices('c1', pg_temp.olive(), 'fix_requested')::text)$$,
  $$values ('illegal'), ('not_found'), ('0'), ('0'), ('1')$$,
  'Given a job not done, or another tech''s job, when a tech asks, then no `fix_requested` is written'
);

-- Answering: c1 corrected to $200

select pg_temp.as_caller(pg_temp.olive());
create temp table c1_fix as select pg_temp.correct('c1', 20000) as answer;
select pg_temp.as_owner();
select results_eq(
  $$values ((select answer ->> 'correction_cents' from c1_fix)),
           (pg_temp.notices('c1', pg_temp.ann(), 'fix_answered')::text),
           (pg_temp.notices('c1', pg_temp.olive(), 'fix_answered')::text),
           (pg_temp.all_notices('c1', 'fix_answered')::text)$$,
  $$values ('3000'), ('1'), ('0'), ('1')$$,
  'Given an open ask, when the owner corrects the job to a new amount, then the tech gets one `fix_answered` notification for that job, and the owner gets none'
);

select pg_temp.as_caller(pg_temp.ann());
select pg_temp.ask('c4');
select pg_temp.as_caller(pg_temp.olive());
create temp table c4_same as select pg_temp.correct('c4', 10000) as answer;
select pg_temp.as_owner();
select results_eq(
  $$values ((select answer ->> 'correction_cents' from c4_same)),
           (pg_temp.open_asks('c4')::text),
           (pg_temp.notices('c4', pg_temp.olive(), 'fix_requested')::text),
           (pg_temp.all_notices('c4', 'fix_answered')::text)$$,
  $$values ('0'), ('1'), ('1'), ('0')$$,
  'Given an open ask, when the owner corrects the job to the same amount (no entry written), then no `fix_answered` is written'
);

select pg_temp.as_caller(pg_temp.olive());
create temp table c5_fix as select pg_temp.correct('c5', 15000) as answer;
select pg_temp.as_owner();
select results_eq(
  $$values ((select answer ->> 'correction_cents' from c5_fix)),
           (pg_temp.all_notices('c5', 'fix_answered')::text),
           (pg_temp.notices('c1', pg_temp.ann(), 'fix_answered')::text)$$,
  $$values ('1500'), ('0'), ('1')$$,
  'Given a done job with no open ask, when the owner corrects its amount, then no `fix_answered` is written'
);

select pg_temp.as_caller(pg_temp.olive());
create temp table c1_fix_again as select pg_temp.correct('c1', 25000) as answer;
select pg_temp.as_owner();
select results_eq(
  $$values ((select answer ->> 'correction_cents' from c1_fix_again)),
           (pg_temp.notices('c1', pg_temp.ann(), 'fix_answered')::text)$$,
  $$values ('1500'), ('1')$$,
  'Given an answered ask, when the owner corrects the job again, then no second `fix_answered` is written'
);

-- Settings

select pg_temp.as_caller(pg_temp.olive());
select pg_temp.set_setting('fix_requested', false);
select pg_temp.as_caller(pg_temp.ann());
create temp table c6_ask as select pg_temp.ask('c6') as outcome;
select pg_temp.as_caller(pg_temp.olive());
select pg_temp.set_setting('fix_requested', true);
select pg_temp.as_caller(pg_temp.ann());
create temp table c7_ask as select pg_temp.ask('c7') as outcome;
select pg_temp.as_owner();
select results_eq(
  $$values ((select outcome from c6_ask)),
           (pg_temp.open_asks('c6')::text),
           (pg_temp.notices('c6', pg_temp.olive(), 'fix_requested')::text),
           (pg_temp.notices('c6', pg_temp.fay(), 'fix_requested')::text),
           ((select outcome from c7_ask)),
           (pg_temp.notices('c7', pg_temp.olive(), 'fix_requested')::text)$$,
  $$values ('asked'), ('1'), ('0'), ('1'), ('asked'), ('1')$$,
  'Given an owner who turned `fix_requested` off in that business, when a tech asks, then the ask is saved and the owner gets no notification; turned on again, the next ask notifies'
);

select pg_temp.as_caller(pg_temp.ann());
select pg_temp.set_setting('fix_answered', false);
select pg_temp.as_caller(pg_temp.olive());
create temp table c6_fix as select pg_temp.correct('c6', 12000) as answer;
select pg_temp.as_caller(pg_temp.ann());
select pg_temp.set_setting('fix_answered', true);
select pg_temp.as_owner();
select results_eq(
  $$values ((select answer ->> 'correction_cents' from c6_fix)),
           (pg_temp.open_asks('c6')::text),
           (pg_temp.notices('c6', pg_temp.ann(), 'fix_answered')::text),
           (pg_temp.notices('c1', pg_temp.ann(), 'fix_answered')::text)$$,
  $$values ('600'), ('0'), ('0'), ('1')$$,
  'Given a tech who turned `fix_answered` off, when the owner corrects the job, then the ask is answered and the tech gets no notification'
);

-- Dan asks about c8, then leaves Key Pro before Olive corrects it.
select pg_temp.as_caller(pg_temp.dan());
create temp table c8_ask as select pg_temp.ask('c8') as outcome;
select pg_temp.as_owner();
update identity.memberships set active = false
 where business_id = pg_temp.key_pro() and user_id = pg_temp.dan();
select pg_temp.as_caller(pg_temp.olive());
create temp table c8_fix as select pg_temp.correct('c8', 13000) as answer;
select pg_temp.as_owner();
update identity.memberships set active = true
 where business_id = pg_temp.key_pro() and user_id = pg_temp.dan();
select results_eq(
  $$values ((select outcome from c8_ask)),
           ((select answer ->> 'correction_cents' from c8_fix)),
           (pg_temp.open_asks('c8')::text),
           (pg_temp.all_notices('c8', 'fix_answered')::text)$$,
  $$values ('asked'), ('900'), ('0'), ('0')$$,
  'Given a tech who is no longer an active member of the business, when the owner corrects a job they asked about, then the ask is answered and the tech gets no `fix_answered`'
);

-- Pushes

select is(
  jsonb_build_array(pg_temp.push_rows('c1', pg_temp.olive(), 'fix_requested'),
                    pg_temp.push_rows('c1', pg_temp.ann(), 'fix_answered')),
  jsonb_build_array(
    jsonb_build_array(jsonb_build_object('userId', pg_temp.olive(), 'jobId', pg_temp.job('c1'),
                                         'category', 'fix_requested', 'matches', true)),
    jsonb_build_array(jsonb_build_object('userId', pg_temp.ann(), 'jobId', pg_temp.job('c1'),
                                         'category', 'fix_answered', 'matches', true))),
  'Given a `fix_requested` or `fix_answered` that should push, when it is saved, then one `NotificationSaved` outbox row with its id, user, job and category is written in the same transaction'
);

-- Olive is quiet while Ann asks about c9; then Ann is quiet while Olive corrects it.
select pg_temp.as_caller(pg_temp.olive());
select messaging.set_quiet_hours(pg_temp.key_pro(), pg_temp.local_now() - interval '90 minutes',
                                 pg_temp.local_now() + interval '450 minutes');
select pg_temp.as_caller(pg_temp.ann());
select pg_temp.ask('c9');
select pg_temp.as_caller(pg_temp.olive());
select messaging.set_quiet_hours(pg_temp.key_pro(), null, null);
select pg_temp.as_caller(pg_temp.ann());
select messaging.set_quiet_hours(pg_temp.key_pro(), pg_temp.local_now() - interval '90 minutes',
                                 pg_temp.local_now() + interval '450 minutes');
select pg_temp.as_caller(pg_temp.olive());
select pg_temp.correct('c9', 11000);
select pg_temp.as_caller(pg_temp.ann());
select messaging.set_quiet_hours(pg_temp.key_pro(), null, null);
select pg_temp.as_owner();
select results_eq(
  $$values (pg_temp.notices('c9', pg_temp.olive(), 'fix_requested')),
           (pg_temp.pushes('c9', pg_temp.olive(), 'fix_requested')),
           (pg_temp.pushes('c9', pg_temp.fay(), 'fix_requested')),
           (pg_temp.notices('c9', pg_temp.ann(), 'fix_answered')),
           (pg_temp.pushes('c9', pg_temp.ann(), 'fix_answered'))$$,
  $$values (1), (0), (1), (1), (0)$$,
  'Given a recipient inside quiet hours and a non-urgent job, when the notice is saved, then the center row is written and no outbox row'
);

-- The doors

select is(
  to_regprocedure('messaging.notify_fix_requested(uuid,uuid,uuid)') is not null
    and to_regprocedure('messaging.notify_fix_answered(uuid,uuid,uuid)') is not null
    and not exists (
      select 1
        from unnest(array['messaging.notify_fix_requested(uuid,uuid,uuid)',
                          'messaging.notify_fix_answered(uuid,uuid,uuid)']) f,
             unnest(array['public', 'anon', 'authenticated', 'service_role', 'jovi_api']) r
       where to_regprocedure(f) is not null
         and (case when r = 'public'
                   then exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                                 where p.oid = to_regprocedure(f) and a.grantee = 0 and a.privilege_type = 'EXECUTE')
                   else has_function_privilege(r, to_regprocedure(f), 'EXECUTE') end)),
  true,
  'Given `messaging.notify_fix_requested` and `messaging.notify_fix_answered`, when their grants are checked, then no role can run them'
);

select results_eq(
  $$values (messaging.is_category('fix_requested')), (messaging.is_category('fix_answered'))$$,
  $$values (true), (true)$$,
  'Given `messaging.is_category`, when it reads `fix_requested` and `fix_answered`, then both are categories'
);

-- Permissions

select results_eq(
  $$values ((select coalesce(string_agg(x.user_id::text, ',' order by x.user_id), 'none')
               from messaging.notifications x
              where x.job_id = pg_temp.job('c1') and x.category = 'fix_requested')),
           (pg_temp.seen_by(pg_temp.bob(), 'select count(*)::text from messaging.notifications where category = ''fix_requested''')),
           (pg_temp.seen_by(pg_temp.olive(), 'select count(*)::text from messaging.notifications where category = ''fix_requested'' and job_id = ''00000000-0000-0000-0000-0000000b19c1'''))$$,
  $$values ('00000000-0000-0000-0000-0000000b19a0,00000000-0000-0000-0000-0000000b19a7'), ('0'), ('1')$$,
  'Given owners of business A and B, when a tech of A asks for a fix, then only A''s `job.change_amount_after_close` holders get `fix_requested` and B''s owner reads none in their center'
);

select results_eq(
  $$values (pg_temp.seen_by(pg_temp.dan(), 'select count(*)::text from messaging.notifications where category = ''fix_answered''')),
           (pg_temp.seen_by(pg_temp.ann(), 'select count(*)::text from messaging.notifications where category = ''fix_answered'' and job_id = ''00000000-0000-0000-0000-0000000b19c1'''))$$,
  $$values ('0'), ('1')$$,
  'Given two techs of a business, when the owner corrects a job one of them asked about, then only that tech gets `fix_answered`; the other tech reads none in their center'
);

select * from finish();
rollback;
