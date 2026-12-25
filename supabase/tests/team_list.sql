-- B114 acceptance: team list with pending invites, resend and cancel.
-- Spec: agent-os/specs/2026-12-15-0635-team-list
-- The API calls identity.team_members, identity.pending_invites, identity.resend_invite and
-- identity.cancel_invite as jovi_api with the caller's claims set. Reads answer a jsonb array
-- (snake_case keys); resend answers {outcome, invite}; cancel answers {outcome}.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

-- Key Pro (A, default 35 percent): owner Olive (does not take jobs), techs Abe (follows the default),
-- Ann (40), Zed (disabled), Rex (removed membership), Gus (removed person). Bob Locks (B): owner Bob;
-- Ann is a tech there too. Ivy, Ned and Cass are invited phones with a login but no business yet
-- (signed up, so they have an identity user: B38 joins need one).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000114a0', '+15550011390', now()), ('00000000-0000-0000-0000-0000000114a1', '+15550011402', now()), ('00000000-0000-0000-0000-0000000114a2', '+15550011391', now()),
  ('00000000-0000-0000-0000-0000000114a3', '+15550011392', now()), ('00000000-0000-0000-0000-0000000114a4', '+15550011393', now()), ('00000000-0000-0000-0000-0000000114a5', '+15550011394', now()),
  ('00000000-0000-0000-0000-0000000114b0', '+15550011395', now()), ('00000000-0000-0000-0000-0000000114c0', '+15550011401', now()), ('00000000-0000-0000-0000-0000000114c1', '+15550011406', now()),
  ('00000000-0000-0000-0000-0000000114c2', '+15550011409', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000114a0', '+15550011390', 'Olive'), ('00000000-0000-0000-0000-0000000114a1', '+15550011402', 'Abe'), ('00000000-0000-0000-0000-0000000114a2', '+15550011391', 'Ann'),
  ('00000000-0000-0000-0000-0000000114a3', '+15550011392', 'Zed'), ('00000000-0000-0000-0000-0000000114a4', '+15550011393', 'Rex'), ('00000000-0000-0000-0000-0000000114a5', '+15550011394', 'Gus'),
  ('00000000-0000-0000-0000-0000000114b0', '+15550011395', 'Bob'),
  ('00000000-0000-0000-0000-0000000114c0', '+15550011401', 'Ivy'), ('00000000-0000-0000-0000-0000000114c1', '+15550011406', 'Ned'),
  ('00000000-0000-0000-0000-0000000114c2', '+15550011409', 'Cass');
update identity.users set deleted_at = now() where id = '00000000-0000-0000-0000-0000000114a5';
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000114a', 'Key Pro', 'America/New_York', 35), ('00000000-0000-0000-0000-00000000114b', 'Bob Locks', 'America/Chicago', 30);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000114d1', '00000000-0000-0000-0000-00000000114a', 'owner', 'Owner'), ('00000000-0000-0000-0000-0000000114d2', '00000000-0000-0000-0000-00000000114a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000114d3', '00000000-0000-0000-0000-00000000114b', 'owner', 'Owner'), ('00000000-0000-0000-0000-0000000114d4', '00000000-0000-0000-0000-00000000114b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000114a'::uuid, '00000000-0000-0000-0000-0000000114d1'::uuid, key from identity.permissions where key <> 'job.accept'
  union all select '00000000-0000-0000-0000-00000000114b', '00000000-0000-0000-0000-0000000114d3', key from identity.permissions
  union all select '00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114d2', 'job.accept'
  union all select '00000000-0000-0000-0000-00000000114b', '00000000-0000-0000-0000-0000000114d4', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active, deleted_at) values
  ('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114a0', '00000000-0000-0000-0000-0000000114d1', null, true, null),
  ('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114a1', '00000000-0000-0000-0000-0000000114d2', null, true, null),
  ('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114a2', '00000000-0000-0000-0000-0000000114d2', 40, true, null),
  ('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114a3', '00000000-0000-0000-0000-0000000114d2', 25, false, null),
  ('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114a4', '00000000-0000-0000-0000-0000000114d2', 30, true, now()),
  ('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114a5', '00000000-0000-0000-0000-0000000114d2', 30, true, null),
  ('00000000-0000-0000-0000-00000000114b', '00000000-0000-0000-0000-0000000114b0', '00000000-0000-0000-0000-0000000114d3', null, true, null),
  ('00000000-0000-0000-0000-00000000114b', '00000000-0000-0000-0000-0000000114a2', '00000000-0000-0000-0000-0000000114d4', 20, true, null);

insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000114e1', '00000000-0000-0000-0000-00000000114a', 'rekey', 'Rekey', 'key', 60), ('00000000-0000-0000-0000-0000000114e2', '00000000-0000-0000-0000-00000000114b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000114f1', '00000000-0000-0000-0000-00000000114a', '+15551117777', 'Carla', '1 Main St', 9),
  ('00000000-0000-0000-0000-0000000114f2', '00000000-0000-0000-0000-00000000114b', '+15553337777', 'Dora', '2 Elm St', 1);

-- A job of Key Pro or Bob Locks held by a tech, then walked to its status, as the trigger asks.
create function pg_temp.add_job(n text, biz uuid, tech uuid, final text) returns void language plpgsql as $$
declare kind uuid := case when biz = '00000000-0000-0000-0000-00000000114a' then '00000000-0000-0000-0000-0000000114e1' else '00000000-0000-0000-0000-0000000114e2' end;
        cust uuid := case when biz = '00000000-0000-0000-0000-00000000114a' then '00000000-0000-0000-0000-0000000114f1' else '00000000-0000-0000-0000-0000000114f2' end;
        maker uuid := case when biz = '00000000-0000-0000-0000-00000000114a' then '00000000-0000-0000-0000-0000000114a0' else '00000000-0000-0000-0000-0000000114b0' end;
        job uuid := ('00000000-0000-0000-0000-0000000114' || n)::uuid;
begin
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at, status, tech_id)
  values (job, biz, cust, kind, '1 Main St', maker, '2031-01-01 12:00Z', '2031-01-06 22:00Z',
          case when final = 'offered' then 'offered' else 'accepted' end, tech);
  if final in ('on_the_way', 'arrived', 'done') then update jobs.jobs set status = 'on_the_way' where id = job; end if;
  if final in ('arrived', 'done') then update jobs.jobs set status = 'arrived' where id = job; end if;
  if final = 'done' then
    update jobs.jobs set status = 'done', amount_cents = 18000, payment_method = 'cash', paid_to = 'tech',
           tech_percent = 40, tech_share_cents = 7200, business_share_cents = 10800,
           closed_at = scheduled_at, closed_by = tech_id where id = job;
  elsif final = 'canceled' then
    update jobs.jobs set status = 'canceled', cancel_reason = 'Customer left', closed_at = now(),
           closed_by = tech_id where id = job;
  elsif final = 'deleted' then
    update jobs.jobs set deleted_at = now() where id = job;
  end if;
end
$$;
-- Ann in A: accepted (01), on the way (02), arrived (03) are open; done (04), canceled (05),
-- offered (06), deleted (07) are not. Zed in A holds an arrived job (08). Ann in B holds two (09, 0a).
select pg_temp.add_job('01', '00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114a2', 'accepted');
select pg_temp.add_job('02', '00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114a2', 'on_the_way');
select pg_temp.add_job('03', '00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114a2', 'arrived');
select pg_temp.add_job('04', '00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114a2', 'done');
select pg_temp.add_job('05', '00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114a2', 'canceled');
select pg_temp.add_job('06', '00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114a2', 'offered');
select pg_temp.add_job('07', '00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114a2', 'deleted');
select pg_temp.add_job('08', '00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114a3', 'arrived');
select pg_temp.add_job('09', '00000000-0000-0000-0000-00000000114b', '00000000-0000-0000-0000-0000000114a2', 'accepted');
select pg_temp.add_job('0a', '00000000-0000-0000-0000-00000000114b', '00000000-0000-0000-0000-0000000114a2', 'arrived');

create function pg_temp.hash(token text) returns bytea language sql as $$
  select sha256(convert_to(token, 'UTF8'))
$$;
grant execute on function pg_temp.hash(text) to jovi_api;
-- Runs one statement and answers its single jsonb value, or {"error": sqlstate}.
create function pg_temp.call(statement text) returns jsonb language plpgsql as $$
declare answer jsonb;
begin
  execute statement into answer;
  return answer;
exception when others then
  return jsonb_build_object('error', sqlstate);
end
$$;
grant execute on function pg_temp.call(text) to jovi_api;
-- A missing function answers an error object; read it as an empty list so each test fails alone.
create function pg_temp.arr(answer jsonb) returns jsonb language sql as $$
  select case when jsonb_typeof(answer) = 'array' then answer else '[]'::jsonb end
$$;
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- Invites of A (created_at gives "newest first"): i1 open (Ivy, 45, 2 days), i5 open and newer
-- (1 day) than i4 it replaced, i6 open but expired (10 days old), i8 open for Abe's phone (3 days),
-- i9 open for Cass (4 days), i2 used, i3 canceled. i7 is Bob Locks'.
insert into identity.invites (id, business_id, phone, name, tech_percent, token_hash, expires_at, invited_by,
                              used_by, used_at, created_at, deleted_at) values
  ('00000000-0000-0000-0000-000000011411', '00000000-0000-0000-0000-00000000114a', '+15550011401', 'Ivy', 45, pg_temp.hash('i1'), now() + interval '5 days', '00000000-0000-0000-0000-0000000114a0', null, null, now() - interval '2 days', null),
  ('00000000-0000-0000-0000-000000011412', '00000000-0000-0000-0000-00000000114a', '+15550011403', 'Una', 30, pg_temp.hash('i2'), now() + interval '5 days', '00000000-0000-0000-0000-0000000114a0', '00000000-0000-0000-0000-0000000114a1', now() - interval '1 day', now() - interval '2 days', null),
  ('00000000-0000-0000-0000-000000011413', '00000000-0000-0000-0000-00000000114a', '+15550011405', 'Cy', 30, pg_temp.hash('i3'), now() + interval '5 days', '00000000-0000-0000-0000-0000000114a0', null, null, now() - interval '2 days', now() - interval '1 day'),
  ('00000000-0000-0000-0000-000000011414', '00000000-0000-0000-0000-00000000114a', '+15550011404', 'Dee', 30, pg_temp.hash('i4'), now() + interval '5 days', '00000000-0000-0000-0000-0000000114a0', null, null, now() - interval '2 days', now() - interval '1 day'),
  ('00000000-0000-0000-0000-000000011415', '00000000-0000-0000-0000-00000000114a', '+15550011404', 'Dee', 30, pg_temp.hash('i5'), now() + interval '6 days', '00000000-0000-0000-0000-0000000114a0', null, null, now() - interval '1 day', null),
  ('00000000-0000-0000-0000-000000011416', '00000000-0000-0000-0000-00000000114a', '+15550011406', 'Ned', 35, pg_temp.hash('i6'), now() - interval '3 days', '00000000-0000-0000-0000-0000000114a0', null, null, now() - interval '10 days', null),
  ('00000000-0000-0000-0000-000000011417', '00000000-0000-0000-0000-00000000114b', '+15550011407', 'Bea', 30, pg_temp.hash('i7'), now() + interval '5 days', '00000000-0000-0000-0000-0000000114b0', null, null, now() - interval '1 day', null),
  ('00000000-0000-0000-0000-000000011418', '00000000-0000-0000-0000-00000000114a', '+15550011402', 'Abe', 35, pg_temp.hash('i8'), now() + interval '4 days', '00000000-0000-0000-0000-0000000114a0', null, null, now() - interval '3 days', null),
  ('00000000-0000-0000-0000-000000011419', '00000000-0000-0000-0000-00000000114a', '+15550011409', 'Cass', 35, pg_temp.hash('i9'), now() + interval '3 days', '00000000-0000-0000-0000-0000000114a0', null, null, now() - interval '4 days', null);

create temp table audit_start as select count(*)::int as n from audit.log;
create temp table sig_start as select md5(string_agg(i::text, '|' order by i.id)) as sig from identity.invites i;

-- Reads, as Olive
select pg_temp.as_caller('00000000-0000-0000-0000-0000000114a0');
create temp table team as select pg_temp.call($$select identity.team_members('00000000-0000-0000-0000-00000000114a')$$) as answer;
create temp table invs as select pg_temp.call($$select identity.pending_invites('00000000-0000-0000-0000-00000000114a')$$) as answer;
reset role;
create temp table audit_after_reads as select count(*)::int as n from audit.log;

select results_eq(
  $$select e ->> 'name', e ->> 'phone', e ->> 'role_key', e ->> 'role_name', (e ->> 'active')::boolean,
           (e ->> 'tech_percent')::int, (e ->> 'percent_in_use')::int
      from team t, jsonb_array_elements(pg_temp.arr(t.answer)) e where e ->> 'name' in ('Ann', 'Zed')
     order by e ->> 'name'$$,
  $$values ('Ann', '+15550011391', 'technician', 'Technician', true, 40, 40),
           ('Zed', '+15550011392', 'technician', 'Technician', false, 25, 25)$$,
  'Given an owner, two active techs and one disabled tech, when the owner reads the team, then they get all four with name, phone, role key and name, active, percent and percent in use'
);
select is((select jsonb_array_length(pg_temp.arr(answer)) from team), 4,
  'Given an owner, two active techs and one disabled tech, when the owner reads the team, then they get all four');

select is(
  (select array_agg(e ->> 'name') from team t, jsonb_array_elements(pg_temp.arr(t.answer)) e),
  array['Olive', 'Abe', 'Ann', 'Zed'],
  'Given a team, when it is read, then members who manage the business come first, then active members, then disabled ones, each by name'
);

select results_eq(
  $$select e ->> 'name', (e ->> 'tech_percent')::int, (e ->> 'percent_in_use')::int
      from team t, jsonb_array_elements(pg_temp.arr(t.answer)) e where e ->> 'name' in ('Abe', 'Ann') order by 1$$,
  $$values ('Abe', null::int, 35), ('Ann', 40, 40)$$,
  'Given a tech at 40% and a tech who follows the default of 35%, when the team is read, then the first shows techPercent 40 and in use 40, the second techPercent null and in use 35'
);

select results_eq(
  $$select e ->> 'name', (e ->> 'manages')::boolean, (e ->> 'takes_jobs')::boolean
      from team t, jsonb_array_elements(pg_temp.arr(t.answer)) e where e ->> 'name' in ('Olive', 'Ann') order by 1$$,
  $$values ('Ann', false, true), ('Olive', true, false)$$,
  'Given the owner and a technician, when the team is read, then the owner has manages true and the technician false, and both show takesJobs from their role''s `job.accept`'
);

select is((select (e ->> 'open_jobs')::int from team t, jsonb_array_elements(pg_temp.arr(t.answer)) e where e ->> 'name' = 'Ann'), 3,
  'Given a tech holding one accepted, one on the way and one arrived job, and also one done, one canceled, one offered and one deleted job, when the team is read, then their openJobs is 3');

select results_eq(
  $$select (e ->> 'active')::boolean, (e ->> 'open_jobs')::int
      from team t, jsonb_array_elements(pg_temp.arr(t.answer)) e where e ->> 'name' = 'Zed'$$,
  $$values (false, 1)$$,
  'Given a disabled tech who still holds an arrived job, when the team is read, then they show active false and openJobs 1'
);

select results_eq(
  $$select (e ->> 'open_jobs')::int, position('Bob' in t.answer::text) = 0
      from team t, jsonb_array_elements(pg_temp.arr(t.answer)) e where e ->> 'name' = 'Ann'$$,
  $$values (3, true)$$,
  'Given a tech who serves businesses A and B with open jobs in both, when the owner of A reads the team, then openJobs counts only A''s jobs and nothing of B is shown'
);

select is(
  (select count(*)::int from team t, jsonb_array_elements(pg_temp.arr(t.answer)) e where e ->> 'name' in ('Rex', 'Gus'))
    - (select 4 - jsonb_array_length(pg_temp.arr(answer)) from team), 0,
  'Given a removed membership or a removed person, when the team is read, then they are not listed'
);

select results_eq(
  $$select (select n from audit_after_reads) = (select n from audit_start), jsonb_array_length(pg_temp.arr(answer)) = 4 from team$$,
  $$values (true, true)$$,
  'Given a team read, when the audit log is read, then no row was written'
);

select is(
  (select array_agg((e ->> 'id')::uuid) from invs t, jsonb_array_elements(pg_temp.arr(t.answer)) e),
  array['00000000-0000-0000-0000-000000011415', '00000000-0000-0000-0000-000000011411', '00000000-0000-0000-0000-000000011418', '00000000-0000-0000-0000-000000011419', '00000000-0000-0000-0000-000000011416']::uuid[],
  'Given an open invite, a used one, a canceled one and one replaced by a newer invite, when the owner reads the invites, then only the open one and the newer one are listed, newest first'
);

select results_eq(
  $$select e ->> 'name', e ->> 'phone', (e ->> 'tech_percent')::int, (e ->> 'sent_at')::timestamptz = i.created_at,
           (e ->> 'expires_at')::timestamptz = i.expires_at
      from invs t, jsonb_array_elements(pg_temp.arr(t.answer)) e join identity.invites i on i.id = (e ->> 'id')::uuid
     where i.id = '00000000-0000-0000-0000-000000011411'$$,
  $$values ('Ivy', '+15550011401', 45, true, true)$$,
  'Given an open invite, when the owner reads the invites, then they get name, phone, percent, sent and expiry times'
);

select results_eq(
  $$select (e ->> 'id')::uuid, (e ->> 'expired')::boolean
      from invs t, jsonb_array_elements(pg_temp.arr(t.answer)) e where (e ->> 'id')::uuid in ('00000000-0000-0000-0000-000000011411', '00000000-0000-0000-0000-000000011416') order by 1$$,
  $$values ('00000000-0000-0000-0000-000000011411'::uuid, false), ('00000000-0000-0000-0000-000000011416'::uuid, true)$$,
  'Given an open invite older than 7 days, when the invites are read, then it is listed with expired true'
);

select is(
  (select position('token' in t.answer::text) = 0 and position(encode(pg_temp.hash('i1'), 'hex') in t.answer::text) = 0
      and position('hash' in t.answer::text) = 0
      and jsonb_array_length(pg_temp.arr(t.answer)) = 5 from invs t),
  true,
  'Given an invite list, when it is read, then no token or token hash is in the answer'
);

-- Calls that must change nothing, as Olive. Abe's phone belongs to an active member.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000114a0');
create temp table noop as select
  pg_temp.call($$select identity.resend_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011412', null, null, null, pg_temp.hash('x1'))$$) as used,
  pg_temp.call($$select identity.resend_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011413', null, null, null, pg_temp.hash('x2'))$$) as canceled,
  pg_temp.call($$select identity.resend_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011414', null, null, null, pg_temp.hash('x3'))$$) as replaced,
  pg_temp.call($$select identity.resend_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114ff', null, null, null, pg_temp.hash('x4'))$$) as unknown,
  pg_temp.call($$select identity.resend_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011417', null, null, null, pg_temp.hash('x5'))$$) as other,
  pg_temp.call($$select identity.resend_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011418', null, null, null, pg_temp.hash('x6'))$$) as member,
  pg_temp.call($$select identity.cancel_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011413')$$) as cancel_canceled,
  pg_temp.call($$select identity.cancel_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011414')$$) as cancel_replaced,
  pg_temp.call($$select identity.cancel_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011412')$$) as cancel_used,
  pg_temp.call($$select identity.cancel_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-0000000114ff')$$) as cancel_unknown,
  pg_temp.call($$select identity.cancel_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011417')$$) as cancel_other;
reset role;
create temp table after_noop as
  select (select md5(string_agg(i::text, '|' order by i.id)) from identity.invites i) = (select sig from sig_start) as same,
         (select count(*)::int from audit.log) = (select n from audit_start) as no_audit;

select results_eq(
  $$select n.used ->> 'outcome', a.same from noop n, after_noop a$$,
  $$values ('used', true)$$,
  'Given a used invite, when the owner resends it, then the answer is used and nothing changes'
);
select results_eq(
  $$select n.canceled ->> 'outcome', n.replaced ->> 'outcome', n.unknown ->> 'outcome', n.other ->> 'outcome', a.same
      from noop n, after_noop a$$,
  $$values ('not_found', 'not_found', 'not_found', 'not_found', true)$$,
  'Given a canceled, replaced or unknown invite, or an invite of another business, when the owner resends it, then the answer is not_found and nothing changes'
);
select results_eq(
  $$select n.member ->> 'outcome', a.same from noop n, after_noop a$$,
  $$values ('already_member', true)$$,
  'Given a pending invite whose phone has since become an active member, when the owner resends it, then the answer is already_member and nothing changes'
);
select results_eq(
  $$select n.cancel_canceled ->> 'outcome', n.cancel_replaced ->> 'outcome', a.same, a.no_audit from noop n, after_noop a$$,
  $$values ('canceled', 'canceled', true, true)$$,
  'Given a canceled or replaced invite, when the owner cancels it again, then the answer is canceled, nothing changes and no audit row is written'
);
select results_eq(
  $$select n.cancel_used ->> 'outcome', a.same from noop n, after_noop a$$,
  $$values ('used', true)$$,
  'Given a used invite, when the owner cancels it, then the answer is used and nothing changes'
);
select results_eq(
  $$select n.cancel_unknown ->> 'outcome', n.cancel_other ->> 'outcome', a.same from noop n, after_noop a$$,
  $$values ('not_found', 'not_found', true)$$,
  'Given an unknown invite or an invite of another business, when the owner cancels it, then the answer is not_found and nothing changes'
);

-- Resend i1 (pending) and i6 (expired); cancel i9 (pending)
select pg_temp.as_caller('00000000-0000-0000-0000-0000000114a0');
create temp table done as select
  pg_temp.call($$select identity.resend_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011411', null, null, null, pg_temp.hash('new-1'))$$) as resent,
  pg_temp.call($$select identity.resend_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011416', null, null, null, pg_temp.hash('new-6'))$$) as resent_expired,
  pg_temp.call($$select identity.cancel_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011419')$$) as canceled;
create temp table invs_after as select pg_temp.call($$select identity.pending_invites('00000000-0000-0000-0000-00000000114a')$$) as answer;
reset role;

select results_eq(
  $$select d.resent ->> 'outcome', n.phone, n.name, n.tech_percent::int, n.expires_at = now() + interval '7 days',
           n.token_hash = pg_temp.hash('new-1'), o.deleted_at is not null
      from done d, identity.invites n, identity.invites o
     where n.id = (d.resent -> 'invite' ->> 'id')::uuid and o.id = '00000000-0000-0000-0000-000000011411'$$,
  $$values ('resent', '+15550011401', 'Ivy', 45, true, true, true)$$,
  'Given a pending invite, when the owner resends it with a new token, then a new invite with the same phone, name and percent expires 7 days from now, the old one is replaced'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000114c0');
create temp table old_join as select pg_temp.call($$select identity.join_invite(pg_temp.hash('i1'))$$) as answer;
reset role;
select is((select answer ->> 'outcome' from old_join), 'expired',
  'Given a resend, when the old token is used to join, then the old token can no longer join');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000114c1');
create temp table ned_join as select pg_temp.call($$select identity.join_invite(pg_temp.hash('new-6'))$$) as answer;
reset role;
select results_eq(
  $$select d.resent_expired ->> 'outcome', j.answer ->> 'outcome' from done d, ned_join j$$,
  $$values ('resent', 'joined')$$,
  'Given an expired pending invite, when the owner resends it, then the new invite works and the tech can join with the new token'
);

select results_eq(
  $$select e.action, e.actor_user_id, position('Ivy' in e::text) = 0, position('+15550011401' in e::text) = 0,
           position(encode(pg_temp.hash('new-1'), 'hex') in e::text) = 0
      from audit.log e
     where e.table_name = 'identity.invites'
       and ((e.action = 'identity.invites.update' and e.row_id = '00000000-0000-0000-0000-000000011411')
         or (e.action = 'identity.invites.insert' and e.row_id = (select (resent -> 'invite' ->> 'id')::uuid from done)))
     order by e.action desc$$,
  $$values ('identity.invites.update', '00000000-0000-0000-0000-0000000114a0'::uuid, true, true, true),
           ('identity.invites.insert', '00000000-0000-0000-0000-0000000114a0'::uuid, true, true, true)$$,
  'Given a resend, when the audit log is read, then it has the replaced invite''s update and the new invite''s insert, with the owner as actor and no phone, name or token values'
);

select is(
  (select jsonb_array_length(pg_temp.arr(answer)) = 4
          and not exists (select 1 from jsonb_array_elements(pg_temp.arr(answer)) e
                           where (e ->> 'id')::uuid = '00000000-0000-0000-0000-000000011419')
     from invs_after),
  true,
  'Given a pending invite, when the owner cancels it, then it leaves the list'
);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000114c2');
create temp table cass_join as select pg_temp.call($$select identity.join_invite(pg_temp.hash('i9'))$$) as answer;
reset role;
select results_eq(
  $$select d.canceled ->> 'outcome', j.answer ->> 'outcome' from done d, cass_join j$$,
  $$values ('canceled', 'expired')$$,
  'Given a pending invite, when the owner cancels it, then its token can no longer join'
);

-- Permissions: Ann (tech of A), Bob (owner of B), Zed (disabled in A)
select pg_temp.as_caller('00000000-0000-0000-0000-0000000114a2');
create temp table tech_calls as select
  pg_temp.call($$select identity.team_members('00000000-0000-0000-0000-00000000114a')$$) ->> 'error' as team,
  pg_temp.call($$select identity.pending_invites('00000000-0000-0000-0000-00000000114a')$$) ->> 'error' as invites,
  pg_temp.call($$select identity.resend_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011415', null, null, null, pg_temp.hash('t1'))$$) ->> 'error' as resend,
  pg_temp.call($$select identity.cancel_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011415')$$) ->> 'error' as cancel;
reset role;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000114b0');
create temp table other_calls as select
  pg_temp.call($$select identity.team_members('00000000-0000-0000-0000-00000000114a')$$) ->> 'error' as team,
  pg_temp.call($$select identity.pending_invites('00000000-0000-0000-0000-00000000114a')$$) ->> 'error' as invites,
  pg_temp.call($$select identity.resend_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011415', null, null, null, pg_temp.hash('t2'))$$) ->> 'error' as resend,
  pg_temp.call($$select identity.cancel_invite('00000000-0000-0000-0000-00000000114a', '00000000-0000-0000-0000-000000011415')$$) ->> 'error' as cancel;
reset role;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000114a3');
create temp table zed_calls as select pg_temp.call($$select identity.team_members('00000000-0000-0000-0000-00000000114a')$$) ->> 'error' as team;
reset role;

select results_eq($$select team, invites, resend, cancel from tech_calls$$,
  $$values ('42501', '42501', '42501', '42501')$$,
  'Given a tech of the business, when they read the team or the invites, or resend or cancel an invite, then the database rejects it');
select results_eq($$select team, invites, resend, cancel from other_calls$$,
  $$values ('42501', '42501', '42501', '42501')$$,
  'Given an owner of another business, when they read this business''s team or invites, or resend or cancel its invite, then the database rejects it');
select results_eq($$select team from zed_calls$$, $$values ('42501')$$,
  'Given a disabled tech, when they read the team, then the database rejects it');

select results_eq(
  $$select p.oid::regprocedure::text, has_function_privilege('jovi_api', p.oid, 'execute'),
           has_function_privilege('authenticated', p.oid, 'execute'), has_function_privilege('anon', p.oid, 'execute'),
           has_function_privilege('service_role', p.oid, 'execute'), p.prosecdef
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where (n.nspname, p.proname) in (('identity', 'team_members'), ('identity', 'pending_invites'),
            ('identity', 'resend_invite'), ('identity', 'cancel_invite'), ('jobs', 'open_job_counts'))
     order by 1$$,
  $$values ('identity.cancel_invite(uuid,uuid)', true, false, false, false, true),
           ('identity.pending_invites(uuid)', true, false, false, false, true),
           ('identity.resend_invite(uuid,uuid,text,text,text,bytea)', true, false, false, false, true),
           ('identity.team_members(uuid)', true, false, false, false, true),
           ('jobs.open_job_counts(uuid)', false, false, false, false, true)$$,
  'Given the four new functions, when their grants are checked, then only `jovi_api` may run them, and the jobs open-count door is granted to no one'
);

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000114a0', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($$select count(*) from identity.invites$$, '42501', null,
  'Given the `authenticated` role, when it selects from identity.invites, then it is refused');
reset role;

select * from finish();
rollback;
