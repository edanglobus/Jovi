-- B116 acceptance: a signed in person ends their own membership in one business. Accepted jobs go
-- back to Unassigned, waiting offers close as taken, the balance stays for the owner to settle,
-- sessions end only when no other active business is left (B117), and the last person who can
-- manage the business is refused. Spec: agent-os/specs/2026-12-19-0215-tech-leaves-business
-- The API calls identity.leave_business as the role jovi_api, with the caller's token claims set.
-- Calls go through a pg_temp helper that catches errors, so each test fails on its own.
-- Stand ins: the spec says "Dani" for every tech. Here Dani is also active in Lock Co, so Sam is
-- the tech whose only business is Key Pro, and Tess is the tech the owner turns off.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);
-- Signals run at commit (B420); this test is one transaction, so they run at once here.
set constraints all immediate;

-- Ids: everything ends in 000116xxxxxx. Businesses 00000x, people 0001xx, jobs 0002xx, roles
-- 0003xx, customers and job types 0004xx, memberships 0005xx.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000116' || s)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.lock_co() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
create function pg_temp.two_co() returns uuid language sql immutable as $$ select pg_temp.id('00000c') $$;
create function pg_temp.solo_co() returns uuid language sql immutable as $$ select pg_temp.id('00000d') $$;
create function pg_temp.olivia() returns uuid language sql immutable as $$ select pg_temp.id('0001a0') $$;
create function pg_temp.dani() returns uuid language sql immutable as $$ select pg_temp.id('0001a1') $$;
create function pg_temp.sam() returns uuid language sql immutable as $$ select pg_temp.id('0001a2') $$;
create function pg_temp.tess() returns uuid language sql immutable as $$ select pg_temp.id('0001a3') $$;
create function pg_temp.vic() returns uuid language sql immutable as $$ select pg_temp.id('0001a4') $$;
create function pg_temp.leo() returns uuid language sql immutable as $$ select pg_temp.id('0001b0') $$;
create function pg_temp.max() returns uuid language sql immutable as $$ select pg_temp.id('0001c0') $$;
create function pg_temp.cara() returns uuid language sql immutable as $$ select pg_temp.id('0001c1') $$;
create function pg_temp.nia() returns uuid language sql immutable as $$ select pg_temp.id('0001d0') $$;
create function pg_temp.ida() returns uuid language sql immutable as $$ select pg_temp.id('0001d1') $$;
create function pg_temp.rex() returns uuid language sql immutable as $$ select pg_temp.id('0001d2') $$;
create function pg_temp.job(n text) returns uuid language sql immutable as $$ select pg_temp.id('0002' || n) $$;
-- Dani's Key Pro membership, so a later join can be told apart from it.
create function pg_temp.dani_kp() returns uuid language sql immutable as $$ select pg_temp.id('0005a1') $$;

-- Fixtures, written as the database owner. Olivia owns Key Pro; Dani, Sam, Tess and Vic (turned
-- off) are its techs. Leo owns Lock Co, where Dani and Tess are techs too. Max and Cara both own
-- Two Co. Nia owns Solo Co; her co-owners Ida (turned off) and Rex (removed) no longer count.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.olivia(), '+15551162010', now()),
  (pg_temp.dani(), '+15551162011', now()),
  (pg_temp.sam(), '+15551162012', now()),
  (pg_temp.tess(), '+15551162013', now()),
  (pg_temp.vic(), '+15551162014', now()),
  (pg_temp.leo(), '+15551162020', now()),
  (pg_temp.max(), '+15551162030', now()),
  (pg_temp.cara(), '+15551162031', now()),
  (pg_temp.nia(), '+15551162040', now()),
  (pg_temp.ida(), '+15551162041', now()),
  (pg_temp.rex(), '+15551162042', now());
insert into identity.users (id, phone, name) values
  (pg_temp.olivia(), '+15551162010', 'Olivia'),
  (pg_temp.dani(), '+15551162011', 'Dani'),
  (pg_temp.sam(), '+15551162012', 'Sam'),
  (pg_temp.tess(), '+15551162013', 'Tess'),
  (pg_temp.vic(), '+15551162014', 'Vic'),
  (pg_temp.leo(), '+15551162020', 'Leo'),
  (pg_temp.max(), '+15551162030', 'Max'),
  (pg_temp.cara(), '+15551162031', 'Cara'),
  (pg_temp.nia(), '+15551162040', 'Nia'),
  (pg_temp.ida(), '+15551162041', 'Ida'),
  (pg_temp.rex(), '+15551162042', 'Rex');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.key_pro(), 'Key Pro', 'America/New_York', 40),
  (pg_temp.lock_co(), 'Lock Co', 'America/Chicago', 35),
  (pg_temp.two_co(), 'Two Co', 'America/Denver', 30),
  (pg_temp.solo_co(), 'Solo Co', 'America/Denver', 30);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('0003ad'), pg_temp.key_pro(), 'owner', 'Owner'),
  (pg_temp.id('0003ae'), pg_temp.key_pro(), 'technician', 'Technician'),
  (pg_temp.id('0003bd'), pg_temp.lock_co(), 'owner', 'Owner'),
  (pg_temp.id('0003be'), pg_temp.lock_co(), 'technician', 'Technician'),
  (pg_temp.id('0003cd'), pg_temp.two_co(), 'owner', 'Owner'),
  (pg_temp.id('0003dd'), pg_temp.solo_co(), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select b, r, key from identity.permissions,
    (values (pg_temp.key_pro(), pg_temp.id('0003ad')), (pg_temp.lock_co(), pg_temp.id('0003bd')),
            (pg_temp.two_co(), pg_temp.id('0003cd')), (pg_temp.solo_co(), pg_temp.id('0003dd'))) o (b, r)
  union all
  select b, r, k from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k,
    (values (pg_temp.key_pro(), pg_temp.id('0003ae')), (pg_temp.lock_co(), pg_temp.id('0003be'))) t (b, r);
insert into identity.memberships (id, business_id, user_id, role_id, tech_percent, active, deleted_at) values
  (pg_temp.id('0005a0'), pg_temp.key_pro(), pg_temp.olivia(), pg_temp.id('0003ad'), null, true, null),
  (pg_temp.dani_kp(), pg_temp.key_pro(), pg_temp.dani(), pg_temp.id('0003ae'), 30, true, null),
  (pg_temp.id('0005a2'), pg_temp.key_pro(), pg_temp.sam(), pg_temp.id('0003ae'), 30, true, null),
  (pg_temp.id('0005a3'), pg_temp.key_pro(), pg_temp.tess(), pg_temp.id('0003ae'), 30, true, null),
  (pg_temp.id('0005a4'), pg_temp.key_pro(), pg_temp.vic(), pg_temp.id('0003ae'), 30, false, null),
  (pg_temp.id('0005b0'), pg_temp.lock_co(), pg_temp.leo(), pg_temp.id('0003bd'), null, true, null),
  (pg_temp.id('0005b1'), pg_temp.lock_co(), pg_temp.dani(), pg_temp.id('0003be'), 35, true, null),
  (pg_temp.id('0005b3'), pg_temp.lock_co(), pg_temp.tess(), pg_temp.id('0003be'), 35, true, null),
  (pg_temp.id('0005c0'), pg_temp.two_co(), pg_temp.max(), pg_temp.id('0003cd'), null, true, null),
  (pg_temp.id('0005c1'), pg_temp.two_co(), pg_temp.cara(), pg_temp.id('0003cd'), null, true, null),
  (pg_temp.id('0005d0'), pg_temp.solo_co(), pg_temp.nia(), pg_temp.id('0003dd'), null, true, null),
  (pg_temp.id('0005d1'), pg_temp.solo_co(), pg_temp.ida(), pg_temp.id('0003dd'), null, false, null),
  (pg_temp.id('0005d2'), pg_temp.solo_co(), pg_temp.rex(), pg_temp.id('0003dd'), null, true, now());
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0004e1'), pg_temp.key_pro(), 'car_lockout', 'Car lockout', 'car', 30),
  (pg_temp.id('0004e2'), pg_temp.lock_co(), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0004f1'), pg_temp.key_pro(), '+15551163333', 'Carla', '1 Main St', 7),
  (pg_temp.id('0004f2'), pg_temp.lock_co(), '+15551163334', 'Cody', '2 Main St', 2);

-- Jobs, written straight in their state. Key Pro: c1 accepted (Dani, by offer) | c2 accepted
-- (Dani, scheduled) | c3 on the way (Dani) | c4 arrived (Dani) | c5 and c6 done (Dani) | c7
-- offered (Dani waiting). Lock Co: d1 accepted (Dani) | d2 offered (Dani waiting).
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       scheduled_at, accepted_at, closed_at, closed_by, created_by)
  select pg_temp.job(j.n), j.business, j.customer, j.job_type, j.status, j.tech,
         '1 Main St, Austin', false, j.scheduled_at, case when j.tech is not null then now() end,
         case when j.status = 'done' then now() end,
         case when j.status = 'done' then j.owner end,
         j.owner
    from (values
      ('c1', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'accepted', pg_temp.dani(), null::timestamptz, pg_temp.olivia()),
      ('c2', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'accepted', pg_temp.dani(), '2027-01-05T15:00:00Z', pg_temp.olivia()),
      ('c3', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'on_the_way', pg_temp.dani(), null, pg_temp.olivia()),
      ('c4', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'arrived', pg_temp.dani(), null, pg_temp.olivia()),
      ('c5', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'done', pg_temp.dani(), null, pg_temp.olivia()),
      ('c6', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'done', pg_temp.dani(), null, pg_temp.olivia()),
      ('c7', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'offered', null, null, pg_temp.olivia()),
      ('d1', pg_temp.lock_co(), pg_temp.id('0004f2'), pg_temp.id('0004e2'), 'accepted', pg_temp.dani(), null, pg_temp.leo()),
      ('d2', pg_temp.lock_co(), pg_temp.id('0004f2'), pg_temp.id('0004e2'), 'offered', null, null, pg_temp.leo())
    ) as j (n, business, customer, job_type, status, tech, scheduled_at, owner);
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, answer, answered_at) values
  (pg_temp.key_pro(), pg_temp.job('c1'), pg_temp.dani(), pg_temp.olivia(), 'accepted', now()),
  (pg_temp.key_pro(), pg_temp.job('c7'), pg_temp.dani(), pg_temp.olivia(), null, null),
  (pg_temp.lock_co(), pg_temp.job('d2'), pg_temp.dani(), pg_temp.leo(), null, null);

-- Dani's unsettled Key Pro lines: c5 -3000 (cash she kept), c6 +1200 (card) = -1800.
insert into ledger.entries (business_id, tech_id, job_id, kind, cents, created_by) values
  (pg_temp.key_pro(), pg_temp.dani(), pg_temp.job('c5'), 'job', -3000, pg_temp.olivia()),
  (pg_temp.key_pro(), pg_temp.dani(), pg_temp.job('c6'), 'job', 1200, pg_temp.olivia());

-- An open Key Pro invite for Dani's phone.
insert into identity.invites (business_id, phone, name, tech_percent, token_hash, expires_at, invited_by) values
  (pg_temp.key_pro(), '+15551162011', 'Dani', 30, sha256('dani-link'), now() + interval '7 days', pg_temp.olivia());

-- Dani, Sam and Tess are each signed in on one phone and hold an old refresh token with no session.
insert into auth.sessions (id, user_id) values
  (pg_temp.id('0006a1'), pg_temp.dani()),
  (pg_temp.id('0006a2'), pg_temp.sam()),
  (pg_temp.id('0006a3'), pg_temp.tess());
insert into auth.refresh_tokens (token, user_id, session_id) values
  ('dani-1', pg_temp.dani(), pg_temp.id('0006a1')), ('dani-old', pg_temp.dani(), null),
  ('sam-1', pg_temp.sam(), pg_temp.id('0006a2')), ('sam-old', pg_temp.sam(), null),
  ('tess-1', pg_temp.tess(), pg_temp.id('0006a3')), ('tess-old', pg_temp.tess(), null);
grant usage on schema extensions to jovi_api;

-- Runs one statement as the API for one caller; a failure answers {error: sqlstate} and rolls
-- back only itself.
create function pg_temp.call(person uuid, statement text) returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  begin
    execute statement into answer;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  return coalesce(answer, 'null'::jsonb);
end
$$;
create function pg_temp.leave(person uuid, business uuid) returns jsonb language sql as $$
  select pg_temp.call(person, format('select identity.leave_business(%L)', business))
$$;

-- Rows one person reads straight on the database with their token, as "businesses jobs members".
create function pg_temp.reads(person uuid, business uuid) returns text
language plpgsql as $$
declare
  seen text;
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  execute format('select (select count(*) from identity.businesses where id = %1$L) || '' '' ||
                         (select count(*) from jobs.jobs where business_id = %1$L) || '' '' ||
                         (select count(*) from identity.memberships where business_id = %1$L)', business)
    into seen;
  reset role;
  return seen;
end
$$;

-- Reads as the database owner.
create function pg_temp.state(n text) returns text language sql as $$
  select status || ' ' || coalesce(tech_id::text, 'no tech') || ' ' || (accepted_at is not null)::text
    from jobs.jobs where id = pg_temp.job(n)
$$;
create function pg_temp.offer(n text) returns text language sql as $$
  select coalesce(o.answer, 'open') || ' ' || case when o.answered_at is null then 'no' else 'yes' end
    from dispatch.job_offers o where o.job_id = pg_temp.job(n) and o.tech_id = pg_temp.dani()
$$;
create function pg_temp.events(n text) returns text language sql as $$
  select coalesce(string_agg(e.from_status || '>' || e.to_status || ' ' || (e.user_id = pg_temp.dani())::text,
                             ', ' order by e.occurred_at), 'none')
    from jobs.job_events e where e.job_id = pg_temp.job(n) and e.from_status is not null
$$;
-- Everything this file can change, in one line; the business filter keeps one business only.
create function pg_temp.world(only_business uuid) returns text language sql as $$
  select concat_ws(' | ',
    (select string_agg(concat_ws(' ', m.business_id, m.user_id, m.role_id, m.active, m.deleted_at is null), ', '
                       order by m.business_id, m.user_id, m.created_at)
       from identity.memberships m where only_business is null or m.business_id = only_business),
    (select string_agg(concat_ws(' ', j.id, j.status, j.tech_id, j.accepted_at is not null), ', ' order by j.id)
       from jobs.jobs j where only_business is null or j.business_id = only_business),
    (select string_agg(concat_ws(' ', o.job_id, o.tech_id, coalesce(o.answer, 'open'), o.answered_at is not null), ', '
                       order by o.job_id, o.tech_id)
       from dispatch.job_offers o where only_business is null or o.business_id = only_business),
    (select string_agg(concat_ws(' ', i.phone, i.deleted_at is null, i.used_at is null), ', ' order by i.id)
       from identity.invites i where only_business is null or i.business_id = only_business),
    (select string_agg(concat_ws(' ', e.id, e.cents), ', ' order by e.id)
       from ledger.entries e where only_business is null or e.business_id = only_business),
    (select count(*) from jobs.job_events e
      where only_business is null or e.business_id = only_business),
    (select count(*) from auth.sessions) || ' ' || (select count(*) from auth.refresh_tokens))
$$;
-- Memberships other than Dani's in Key Pro, to see that only hers changed.
create function pg_temp.other_members() returns text language sql as $$
  select string_agg(concat_ws(' ', m.business_id, m.user_id, m.role_id, m.active, m.deleted_at is null), ', '
                    order by m.business_id, m.user_id, m.created_at)
    from identity.memberships m where m.id <> pg_temp.dani_kp()
$$;
create function pg_temp.sign_ins(person uuid) returns text language sql as $$
  select (select count(*) from auth.sessions where user_id = person) || ' ' ||
         (select count(*) from auth.refresh_tokens where user_id = person::text)
$$;
create function pg_temp.told() returns integer language sql as $$
  select (select count(*)::integer from messaging.notifications)
       + (select count(*)::integer from platform.outbox)
$$;
create function pg_temp.boards() returns text language sql as $$
  select coalesce(string_agg(case b.business_id when pg_temp.key_pro() then 'key_pro' else 'lock_co' end, ' '
                             order by b.business_id), 'none')
    from jobs.board_changes b where b.business_id in (pg_temp.key_pro(), pg_temp.lock_co())
$$;
create function pg_temp.invite_open() returns boolean language sql as $$
  select exists (select 1 from identity.invites i where i.token_hash = sha256('dani-link')
                    and i.deleted_at is null and i.used_at is null)
$$;

-- Every call is kept by name, with what the database held right after it.
create temp table answers (name text primary key, answer jsonb, world text, key_pro text,
                           others text, told integer, boards text, invite_open boolean,
                           dani text, sam text, tess text);
create function pg_temp.keep(name text, answer jsonb) returns void language sql as $$
  insert into answers values (name, answer, pg_temp.world(null), pg_temp.world(pg_temp.key_pro()),
    pg_temp.other_members(), pg_temp.told(), pg_temp.boards(), pg_temp.invite_open(),
    pg_temp.sign_ins(pg_temp.dani()), pg_temp.sign_ins(pg_temp.sam()), pg_temp.sign_ins(pg_temp.tess()))
$$;
create function pg_temp.kept(name text) returns answers language sql as $$
  select a from answers a where a.name = kept.name
$$;

select pg_temp.keep('before', null);
select pg_temp.keep('olivia', pg_temp.leave(pg_temp.olivia(), pg_temp.key_pro()));
select pg_temp.keep('leo', pg_temp.leave(pg_temp.leo(), pg_temp.key_pro()));
select pg_temp.keep('vic', pg_temp.leave(pg_temp.vic(), pg_temp.key_pro()));
select pg_temp.keep('sam_lock_co', pg_temp.leave(pg_temp.sam(), pg_temp.lock_co()));
select pg_temp.keep('max', pg_temp.leave(pg_temp.max(), pg_temp.two_co()));
select pg_temp.keep('nia', pg_temp.leave(pg_temp.nia(), pg_temp.solo_co()));
select pg_temp.keep('tess_off', pg_temp.call(pg_temp.olivia(),
  format('select identity.disable_member(%L, %L)', pg_temp.key_pro(), pg_temp.tess())));
-- The board signal rows are gone before Dani leaves, so a new one shows the board moved.
delete from jobs.board_changes where business_id in (pg_temp.key_pro(), pg_temp.lock_co());
select pg_temp.keep('dani', pg_temp.leave(pg_temp.dani(), pg_temp.key_pro()));
create temp table dani_reads as select pg_temp.reads(pg_temp.dani(), pg_temp.key_pro()) as key_pro,
                                       pg_temp.reads(pg_temp.dani(), pg_temp.lock_co()) as lock_co;
select pg_temp.keep('team', pg_temp.call(pg_temp.olivia(),
  format('select identity.team_members(%L)', pg_temp.key_pro())));
select pg_temp.keep('turn_on', pg_temp.call(pg_temp.olivia(),
  format('select identity.enable_member(%L, %L)', pg_temp.key_pro(), pg_temp.dani())));
select pg_temp.keep('again', pg_temp.leave(pg_temp.dani(), pg_temp.key_pro()));
select pg_temp.keep('sam', pg_temp.leave(pg_temp.sam(), pg_temp.key_pro()));
select pg_temp.keep('balances', pg_temp.call(pg_temp.olivia(),
  format('select ledger.balances(%L)', pg_temp.key_pro())));
select pg_temp.keep('settle', pg_temp.call(pg_temp.olivia(),
  format('select ledger.close_settlement(%L, %L)', pg_temp.key_pro(), pg_temp.dani())));
select pg_temp.keep('balances_after', pg_temp.call(pg_temp.olivia(),
  format('select ledger.balances(%L)', pg_temp.key_pro())));
select pg_temp.keep('invite', pg_temp.call(pg_temp.olivia(),
  format('select identity.create_invite(%L, null, %L, null, %L, 30::smallint, %L::bytea)',
         pg_temp.key_pro(), '+15551162011', 'Dani', sha256('dani-again'))));
select pg_temp.keep('join', pg_temp.call(pg_temp.dani(),
  format('select identity.join_invite(%L::bytea)', sha256('dani-again'))));

-- Leave

select results_eq(
  $$select a.answer ->> 'outcome', a.answer -> 'member' ->> 'user_id', a.answer -> 'member' ->> 'business_id',
           a.answer -> 'member' ->> 'active',
           (select m.active::text || ' ' || (m.deleted_at is not null)::text from identity.memberships m
             where m.id = pg_temp.dani_kp())
      from pg_temp.kept('dani') a$$,
  $$values ('left', pg_temp.dani()::text, pg_temp.key_pro()::text, 'false', 'false true')$$,
  'Given Dani is an active tech of Key Pro, when Dani leaves Key Pro, then the answer is left with her member not active and her membership is removed'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', key_pro from dani_reads$$,
  $$values ('left', '0 0 0')$$,
  'Given Dani left Key Pro, when she reads with her old token, then she gets no row of Key Pro'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome',
           jsonb_typeof((pg_temp.kept('team')).answer),
           (select count(*)::int from jsonb_array_elements((pg_temp.kept('team')).answer) t
             where t ->> 'user_id' = pg_temp.dani()::text),
           (pg_temp.kept('turn_on')).answer ->> 'outcome'$$,
  $$values ('left', 'array', 0, 'not_found')$$,
  'Given Dani left Key Pro, when the owner lists the team or turns Dani on, then Dani is not listed and the turn on answers not found'
);

select results_eq(
  $$select l.actor_user_id, l.business_id, l.after ->> 'active', l.after ->> 'deleted_at' is not null
      from audit.log l
     where l.action = 'identity.memberships.update' and l.row_id = pg_temp.dani_kp()$$,
  $$values (pg_temp.dani(), pg_temp.key_pro(), 'false', true)$$,
  'Given Dani left Key Pro, when the audit log is read, then it has the membership change by Dani'
);

select results_eq(
  $$values ((pg_temp.kept('before')).invite_open, (pg_temp.kept('dani')).invite_open)$$,
  $$values (true, false)$$,
  'Given an open invite for Dani''s phone in Key Pro, when Dani leaves, then the invite stops working'
);

select results_eq(
  $$select (pg_temp.kept('invite')).answer ->> 'outcome', (pg_temp.kept('join')).answer ->> 'outcome',
           m.id <> pg_temp.dani_kp(), m.active, r.key
      from identity.memberships m join identity.roles r on r.id = m.role_id
     where m.business_id = pg_temp.key_pro() and m.user_id = pg_temp.dani() and m.deleted_at is null$$,
  $$values ('created', 'joined', true, true, 'technician')$$,
  'Given Dani left Key Pro, when the owner invites her again and she joins, then she has a new active membership as a tech'
);

-- Jobs and offers (as B256 and B261)

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', pg_temp.state('c1'), pg_temp.state('c2')$$,
  $$values ('left', 'new no tech false', 'new no tech false')$$,
  'Given Dani holds an accepted job and a scheduled accepted job, when Dani leaves, then both are new with no tech and no accepted time'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', pg_temp.state('c3'), pg_temp.state('c4')$$,
  $$values ('left', 'on_the_way ' || pg_temp.dani() || ' true', 'arrived ' || pg_temp.dani() || ' true')$$,
  'Given Dani holds an on the way job and an arrived job, when Dani leaves, then both stay with Dani at their status'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', pg_temp.state('c5')$$,
  $$values ('left', 'done ' || pg_temp.dani() || ' true')$$,
  'Given Dani holds a done job, when Dani leaves, then it stays with Dani'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', (select answer from dispatch.job_offers
     where job_id = pg_temp.job('c1') and tech_id = pg_temp.dani())$$,
  $$values ('left', 'taken')$$,
  'Given Dani''s accepted offer on a job that goes back, when Dani leaves, then that offer reads taken'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', pg_temp.offer('c7')$$,
  $$values ('left', 'taken yes')$$,
  'Given Dani has an offer waiting for an answer, when Dani leaves, then it reads taken with an answered time'
);

select results_eq(
  $$select pg_temp.events('c1'), pg_temp.events('c2')$$,
  $$values ('accepted>new true', 'accepted>new true')$$,
  'Given a job goes back, when Dani leaves, then its history gains accepted to new by Dani'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', (pg_temp.kept('dani')).told = (pg_temp.kept('tess_off')).told$$,
  $$values ('left', true)$$,
  'Given a job goes back, when Dani leaves, then no one gets a notification and no outbox row is written'
);

select is(
  (pg_temp.kept('dani')).boards, 'key_pro',
  'Given a job goes back, when Dani leaves, then the business''s board signal moves'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', pg_temp.state('d1'), pg_temp.offer('d2')$$,
  $$values ('left', 'accepted ' || pg_temp.dani() || ' true', 'open no')$$,
  'Given Dani also holds an accepted job and a waiting offer in Lock Co, when Dani leaves Key Pro, then both stay as they were'
);

-- Balance (as B17, B18)

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', b ->> 'tech_name', (b ->> 'balance_cents')::bigint,
           (select string_agg(e.cents::text, ' ' order by e.cents) from ledger.entries e
             where e.business_id = pg_temp.key_pro() and e.tech_id = pg_temp.dani())
      from jsonb_array_elements((pg_temp.kept('balances')).answer) b
     where b ->> 'tech_id' = pg_temp.dani()::text$$,
  $$values ('left', 'Dani', -1800::bigint, '-3000 1200')$$,
  'Given Dani has unsettled ledger lines in Key Pro, when Dani leaves, then the owner''s balances still list Dani by name with the same cents and her lines are unchanged'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', s.answer ->> 'outcome',
           s.answer -> 'settlement' ->> 'amount_cents', s.answer -> 'settlement' ->> 'entry_count',
           (select b ->> 'balance_cents' from jsonb_array_elements((pg_temp.kept('balances_after')).answer) b
             where b ->> 'tech_id' = pg_temp.dani()::text)
      from pg_temp.kept('settle') s$$,
  $$values ('left', 'closed', '-1800', '2', '0')$$,
  'Given Dani left with a balance, when the owner closes Dani''s week, then the settlement takes all her lines and her balance reads zero'
);

-- Sessions (B117 rule)

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', (pg_temp.kept('dani')).dani, lock_co from dani_reads$$,
  $$values ('left', '1 2', '1 1 1')$$,
  'Given Dani is also active in Lock Co, when Dani leaves Key Pro, then every session and refresh token of Dani stays and she still reads Lock Co''s rows'
);

select results_eq(
  $$select (pg_temp.kept('sam')).answer ->> 'outcome', (pg_temp.kept('dani')).sam, (pg_temp.kept('sam')).sam$$,
  $$values ('left', '1 2', '0 0')$$,
  'Given Key Pro is Dani''s only active business, when Dani leaves, then every session and refresh token of Dani is gone'
);

select results_eq(
  $$select (pg_temp.kept('tess_off')).answer ->> 'outcome', (pg_temp.kept('tess_off')).tess,
           to_regprocedure('identity.end_sessions_if_no_business(uuid)') is not null$$,
  $$values ('disabled', '1 2', true)$$,
  'Given Dani is also active in Lock Co, when the owner turns Dani off in Key Pro, then every session of Dani stays (turn off keeps the B117 rule through the moved door)'
);

-- Last manager

select results_eq(
  $$select (pg_temp.kept('olivia')).answer, (pg_temp.kept('olivia')).world = (pg_temp.kept('before')).world$$,
  $$values ('{"outcome": "last_manager"}'::jsonb, true)$$,
  'Given Olivia is the only member of Key Pro who can manage it, when Olivia leaves, then the answer is last_manager and nothing changes'
);

select results_eq(
  $$select (pg_temp.kept('max')).answer ->> 'outcome', (pg_temp.kept('max')).answer -> 'member' ->> 'user_id',
           (select m.active from identity.memberships m where m.id = pg_temp.id('0005c1'))$$,
  $$values ('left', pg_temp.max()::text, true)$$,
  'Given Olivia and a co-owner can both manage Key Pro, when Olivia leaves, then the answer is left'
);

select results_eq(
  $$select (pg_temp.kept('nia')).answer, (pg_temp.kept('nia')).world = (pg_temp.kept('max')).world$$,
  $$values ('{"outcome": "last_manager"}'::jsonb, true)$$,
  'Given the co-owner is turned off or removed, when Olivia leaves, then the answer is last_manager'
);

-- Retry and refusals

select results_eq(
  $$select (pg_temp.kept('again')).answer = (pg_temp.kept('dani')).answer, (pg_temp.kept('again')).answer ->> 'outcome',
           (pg_temp.kept('again')).world = (pg_temp.kept('turn_on')).world$$,
  $$values (true, 'left', true)$$,
  'Given Dani already left Key Pro, when she leaves again, then the answer is the same and no other row changes'
);

select results_eq(
  $$select (pg_temp.kept('vic')).answer, (pg_temp.kept('vic')).world = (pg_temp.kept('leo')).world$$,
  $$values ('{"outcome": "not_found"}'::jsonb, true)$$,
  'Given Dani was turned off in Key Pro, when she leaves, then the answer is not_found and nothing changes'
);

select results_eq(
  $$select (pg_temp.kept('sam_lock_co')).answer, (pg_temp.kept('sam_lock_co')).world = (pg_temp.kept('vic')).world$$,
  $$values ('{"outcome": "not_found"}'::jsonb, true)$$,
  'Given Dani was never in Lock Co, when she leaves Lock Co, then the answer is not_found'
);

-- Permissions

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', (pg_temp.kept('dani')).others = (pg_temp.kept('tess_off')).others$$,
  $$values ('left', true)$$,
  'Given a tech of Key Pro, when they leave, then only their own membership changes (the body names no other person)'
);

select results_eq(
  $$select (pg_temp.kept('leo')).answer, (pg_temp.kept('leo')).key_pro = (pg_temp.kept('olivia')).key_pro$$,
  $$values ('{"outcome": "not_found"}'::jsonb, true)$$,
  'Given the owner of Lock Co, when they leave Key Pro where they are no member, then the answer is not_found and nothing in Key Pro changes'
);

select ok(
  to_regprocedure('identity.end_sessions_if_no_business(uuid)') is not null
  and not has_function_privilege('jovi_api', 'identity.end_sessions_if_no_business(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'identity.end_sessions_if_no_business(uuid)', 'execute'),
  'Given the API role or a signed in person, when they call identity.end_sessions_if_no_business, then they may not'
);

select ok(
  to_regprocedure('identity.leave_business(uuid)') is not null
  and has_function_privilege('jovi_api', 'identity.leave_business(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'identity.leave_business(uuid)', 'execute')
  and not has_function_privilege('anon', 'identity.leave_business(uuid)', 'execute'),
  'Given a signed in person, when they call identity.leave_business directly, then they may not; only the API role can run it'
);

select * from finish();
rollback;
