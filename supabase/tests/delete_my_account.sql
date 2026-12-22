-- B323 acceptance: a person deletes their own account. identity.my_account_deletion reads what the
-- delete does; identity.delete_my_account erases the login and personal data everywhere, closes a
-- business the caller is the sole owner of, and keeps money, jobs and audit rows ("Removed person").
-- Spec: agent-os/specs/2026-12-22-0130-delete-my-account
-- The API calls both as the role jovi_api with the caller's token claims set, through a pg_temp
-- helper that catches errors, so each test fails on its own.
-- Answers (snake_case, the repo maps them):
--   my_account_deletion() -> {can_delete, businesses: [{business_id, name, closes,
--                             balances: [{tech_id, tech_name, balance_cents}], started_jobs}]}
--   delete_my_account(code_ok) -> {outcome: 'deleted', deleted_at, closed_business_ids}
--                            | {outcome: 'open_balance'} | {outcome: 'started_job'}
--                            | {outcome: 'code_invalid'} (B391: code_ok is not true, a live person)
-- B391 (spec 2026-12-22-1804-delete-account-code): the API says if the emailed code was right.
-- Stand ins (the spec says "Dani" for several techs whose facts clash): Mike is the tech owed $85
-- and the tech "in no other business"; Hal holds a job on the way; Ida holds an arrived job; Erin
-- was erased in Bright Home before; Nora is in no business; Kim is a Key Pro tech owed $50; Leo
-- owns Lock Co. Avi settles Dani and Mike between the reads and the deletes. Door Co (review of
-- #618): Olga its sole active owner, Pat an owner turned off, Tom a tech with a job on the way,
-- Rae left it with a job arrived. Uma's account was already erased (deleted_at set) but her codes,
-- sessions, filters, settings and her Lock Co membership were never cleaned.
begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

-- Ids end in 000323xxxxxx. Businesses 00000x, people 0001xx, jobs 0002xx, roles 0003xx,
-- customers and job types 0004xx, memberships 0005xx, sessions 0006xx, ledger 0007xx.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000323' || s)::uuid
$$;
create function pg_temp.bright() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.key_pro() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
create function pg_temp.lock_co() returns uuid language sql immutable as $$ select pg_temp.id('00000c') $$;
create function pg_temp.avi() returns uuid language sql immutable as $$ select pg_temp.id('0001a0') $$;
create function pg_temp.dani() returns uuid language sql immutable as $$ select pg_temp.id('0001a1') $$;
create function pg_temp.mike() returns uuid language sql immutable as $$ select pg_temp.id('0001a2') $$;
create function pg_temp.sam() returns uuid language sql immutable as $$ select pg_temp.id('0001a3') $$;
create function pg_temp.lee() returns uuid language sql immutable as $$ select pg_temp.id('0001a4') $$;
create function pg_temp.jordan() returns uuid language sql immutable as $$ select pg_temp.id('0001a5') $$;
create function pg_temp.leo() returns uuid language sql immutable as $$ select pg_temp.id('0001a6') $$;
create function pg_temp.hal() returns uuid language sql immutable as $$ select pg_temp.id('0001a7') $$;
create function pg_temp.ida() returns uuid language sql immutable as $$ select pg_temp.id('0001a8') $$;
create function pg_temp.kim() returns uuid language sql immutable as $$ select pg_temp.id('0001a9') $$;
create function pg_temp.erin() returns uuid language sql immutable as $$ select pg_temp.id('0001aa') $$;
create function pg_temp.nora() returns uuid language sql immutable as $$ select pg_temp.id('0001ab') $$;
create function pg_temp.door_co() returns uuid language sql immutable as $$ select pg_temp.id('00000d') $$;
create function pg_temp.olga() returns uuid language sql immutable as $$ select pg_temp.id('0001b0') $$;
create function pg_temp.pat() returns uuid language sql immutable as $$ select pg_temp.id('0001b1') $$;
create function pg_temp.tom() returns uuid language sql immutable as $$ select pg_temp.id('0001b2') $$;
create function pg_temp.rae() returns uuid language sql immutable as $$ select pg_temp.id('0001b3') $$;
create function pg_temp.uma() returns uuid language sql immutable as $$ select pg_temp.id('0001b4') $$;
create function pg_temp.job(n text) returns uuid language sql immutable as $$ select pg_temp.id('0002' || n) $$;

-- Fixtures, written as the database owner.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id('0001' || p), '+1555323' || n, now()
    from (values ('a0', '0010'), ('a1', '0011'), ('a2', '0012'), ('a3', '0013'), ('a4', '0014'),
                 ('a5', '0015'), ('a6', '0016'), ('a7', '0017'), ('a8', '0018'), ('a9', '0019'),
                 ('aa', '0020'), ('ab', '0021'), ('b0', '0022'), ('b1', '0023'), ('b2', '0024'),
                 ('b3', '0025')) v (p, n);
insert into auth.users (id) values (pg_temp.uma());
insert into identity.users (id, phone, name, username) values
  (pg_temp.avi(), '+15553230010', 'Avi', 'avi.b'),
  (pg_temp.dani(), '+15553230011', 'Dani', 'dani.b'),
  (pg_temp.mike(), '+15553230012', 'Mike', 'mike.b'),
  (pg_temp.sam(), '+15553230013', 'Sam', 'sam.b'),
  (pg_temp.lee(), '+15553230014', 'Lee', null),
  (pg_temp.jordan(), '+15553230015', 'Jordan', 'jordan.b'),
  (pg_temp.leo(), '+15553230016', 'Leo', null),
  (pg_temp.hal(), '+15553230017', 'Hal', null),
  (pg_temp.ida(), '+15553230018', 'Ida', null),
  (pg_temp.kim(), '+15553230019', 'Kim', null),
  (pg_temp.erin(), '+15553230020', 'Erin', null),
  (pg_temp.nora(), '+15553230021', 'Nora', 'nora.b'),
  (pg_temp.olga(), '+15553230022', 'Olga', null),
  (pg_temp.pat(), '+15553230023', 'Pat', null),
  (pg_temp.tom(), '+15553230024', 'Tom', null),
  (pg_temp.rae(), '+15553230025', 'Rae', null);
-- Uma was erased in her last business a day ago (B232): her identity row is already cleared.
insert into identity.users (id, deleted_at) values (pg_temp.uma(), now() - interval '1 day');
insert into identity.user_logins (user_id, email, password_hash) values
  (pg_temp.avi(), 'avi-b323@example.com', '$argon2id$v=19$m=19456,t=2,p=1$avi'),
  (pg_temp.dani(), 'dani-b323@example.com', '$argon2id$v=19$m=19456,t=2,p=1$dani'),
  (pg_temp.mike(), 'mike-b323@example.com', '$argon2id$v=19$m=19456,t=2,p=1$mike'),
  (pg_temp.jordan(), 'jordan-b323@example.com', '$argon2id$v=19$m=19456,t=2,p=1$jordan'),
  (pg_temp.nora(), 'nora-b323@example.com', '$argon2id$v=19$m=19456,t=2,p=1$nora');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.bright(), 'Bright Home', 'America/New_York', 40),
  (pg_temp.key_pro(), 'Key Pro', 'America/Chicago', 35),
  (pg_temp.lock_co(), 'Lock Co', 'America/Denver', 30),
  (pg_temp.door_co(), 'Door Co', 'America/Denver', 30);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('0003ad'), pg_temp.bright(), 'owner', 'Owner'),
  (pg_temp.id('0003ae'), pg_temp.bright(), 'technician', 'Technician'),
  (pg_temp.id('0003bd'), pg_temp.key_pro(), 'owner', 'Owner'),
  (pg_temp.id('0003be'), pg_temp.key_pro(), 'technician', 'Technician'),
  (pg_temp.id('0003cd'), pg_temp.lock_co(), 'owner', 'Owner'),
  (pg_temp.id('0003ce'), pg_temp.lock_co(), 'technician', 'Technician'),
  (pg_temp.id('0003dd'), pg_temp.door_co(), 'owner', 'Owner'),
  (pg_temp.id('0003de'), pg_temp.door_co(), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select b, r, key from identity.permissions,
    (values (pg_temp.bright(), pg_temp.id('0003ad')), (pg_temp.key_pro(), pg_temp.id('0003bd')),
            (pg_temp.lock_co(), pg_temp.id('0003cd')), (pg_temp.door_co(), pg_temp.id('0003dd'))) o (b, r)
  union all
  select b, r, k from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k,
    (values (pg_temp.bright(), pg_temp.id('0003ae')), (pg_temp.key_pro(), pg_temp.id('0003be')),
            (pg_temp.lock_co(), pg_temp.id('0003ce')), (pg_temp.door_co(), pg_temp.id('0003de'))) t (b, r);
insert into identity.memberships (id, business_id, user_id, role_id, tech_percent, active, deleted_at) values
  (pg_temp.id('0005a0'), pg_temp.bright(), pg_temp.avi(), pg_temp.id('0003ad'), null, true, null),
  (pg_temp.id('0005a1'), pg_temp.bright(), pg_temp.dani(), pg_temp.id('0003ae'), 40, true, null),
  (pg_temp.id('0005a2'), pg_temp.bright(), pg_temp.mike(), pg_temp.id('0003ae'), 40, true, null),
  (pg_temp.id('0005a5'), pg_temp.bright(), pg_temp.jordan(), pg_temp.id('0003ae'), 40, true, null),
  (pg_temp.id('0005a7'), pg_temp.bright(), pg_temp.hal(), pg_temp.id('0003ae'), 40, true, null),
  (pg_temp.id('0005a8'), pg_temp.bright(), pg_temp.ida(), pg_temp.id('0003ae'), 40, true, null),
  (pg_temp.id('0005aa'), pg_temp.bright(), pg_temp.erin(), pg_temp.id('0003ae'), 40, false, now() - interval '2 days'),
  (pg_temp.id('0005b3'), pg_temp.key_pro(), pg_temp.sam(), pg_temp.id('0003bd'), null, true, null),
  (pg_temp.id('0005b4'), pg_temp.key_pro(), pg_temp.lee(), pg_temp.id('0003bd'), null, true, null),
  (pg_temp.id('0005b5'), pg_temp.key_pro(), pg_temp.jordan(), pg_temp.id('0003be'), 35, true, null),
  (pg_temp.id('0005b9'), pg_temp.key_pro(), pg_temp.kim(), pg_temp.id('0003be'), 35, true, null),
  (pg_temp.id('0005ba'), pg_temp.key_pro(), pg_temp.erin(), pg_temp.id('0003be'), 35, true, null),
  (pg_temp.id('0005c6'), pg_temp.lock_co(), pg_temp.leo(), pg_temp.id('0003cd'), null, true, null),
  (pg_temp.id('0005c5'), pg_temp.lock_co(), pg_temp.jordan(), pg_temp.id('0003ce'), 30, false, now() - interval '10 days'),
  (pg_temp.id('0005c4'), pg_temp.lock_co(), pg_temp.uma(), pg_temp.id('0003ce'), 30, false, now() - interval '3 days'),
  (pg_temp.id('0005d0'), pg_temp.door_co(), pg_temp.olga(), pg_temp.id('0003dd'), null, true, null),
  (pg_temp.id('0005d1'), pg_temp.door_co(), pg_temp.pat(), pg_temp.id('0003dd'), null, false, null),
  (pg_temp.id('0005d2'), pg_temp.door_co(), pg_temp.tom(), pg_temp.id('0003de'), 30, true, null),
  (pg_temp.id('0005d3'), pg_temp.door_co(), pg_temp.rae(), pg_temp.id('0003de'), 30, false, now() - interval '1 day');
-- The owner erased Erin in Bright Home two days ago (B232).
insert into identity.erased_members (business_id, user_id, erased_at) values
  (pg_temp.bright(), pg_temp.erin(), now() - interval '2 days');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0004e1'), pg_temp.bright(), 'car_lockout', 'Car lockout', 'car', 30),
  (pg_temp.id('0004e2'), pg_temp.key_pro(), 'car_lockout', 'Car lockout', 'car', 30),
  (pg_temp.id('0004e3'), pg_temp.lock_co(), 'car_lockout', 'Car lockout', 'car', 30),
  (pg_temp.id('0004e4'), pg_temp.door_co(), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0004f1'), pg_temp.bright(), '+15553233331', 'Carla', '1 Main St', 4),
  (pg_temp.id('0004f2'), pg_temp.key_pro(), '+15553233332', 'Cody', '2 Main St', 1),
  (pg_temp.id('0004f3'), pg_temp.lock_co(), '+15553233333', 'Cleo', '3 Main St', 1),
  (pg_temp.id('0004f4'), pg_temp.door_co(), '+15553233334', 'Cy', '4 Main St', 2);

-- Jobs, written straight in their state. Bright Home: b1 done (Dani) | b2 done (Mike) | b3
-- accepted (Dani, by offer) | b4 offered (Dani waiting) | b5 on the way (Hal) | b6 arrived (Ida)
-- | b7 done (Dani); b5 and b6 are canceled after Hal's and Ida's calls. Key Pro: c1 done (Kim). Lock Co: d1 done (Jordan).
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       accepted_at, closed_at, closed_by, created_by)
  select pg_temp.job(j.n), j.business, j.customer, j.job_type, j.status, j.tech,
         '1 Main St, Austin', false, case when j.tech is not null then now() end,
         case when j.status = 'done' then now() end,
         case when j.status = 'done' then j.owner end, j.owner
    from (values
      ('b1', pg_temp.bright(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'done', pg_temp.dani(), pg_temp.avi()),
      ('b2', pg_temp.bright(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'done', pg_temp.mike(), pg_temp.avi()),
      ('b3', pg_temp.bright(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'accepted', pg_temp.dani(), pg_temp.avi()),
      ('b4', pg_temp.bright(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'offered', null, pg_temp.avi()),
      ('b5', pg_temp.bright(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'on_the_way', pg_temp.hal(), pg_temp.avi()),
      ('b6', pg_temp.bright(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'arrived', pg_temp.ida(), pg_temp.avi()),
      ('b7', pg_temp.bright(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'done', pg_temp.dani(), pg_temp.avi()),
      ('c1', pg_temp.key_pro(), pg_temp.id('0004f2'), pg_temp.id('0004e2'), 'done', pg_temp.kim(), pg_temp.sam()),
      ('d1', pg_temp.lock_co(), pg_temp.id('0004f3'), pg_temp.id('0004e3'), 'done', pg_temp.jordan(), pg_temp.leo()),
      ('e1', pg_temp.door_co(), pg_temp.id('0004f4'), pg_temp.id('0004e4'), 'on_the_way', pg_temp.tom(), pg_temp.olga()),
      ('e2', pg_temp.door_co(), pg_temp.id('0004f4'), pg_temp.id('0004e4'), 'arrived', pg_temp.rae(), pg_temp.olga())
    ) as j (n, business, customer, job_type, status, tech, owner);
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, answer, answered_at) values
  (pg_temp.bright(), pg_temp.job('b3'), pg_temp.dani(), pg_temp.avi(), 'accepted', now()),
  (pg_temp.bright(), pg_temp.job('b4'), pg_temp.dani(), pg_temp.avi(), null, null);

-- Money (unsettled): Dani owes $310, Mike is owed $85, Kim is owed $50, Jordan owes Lock Co $40.
insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents, created_by) values
  (pg_temp.id('0007a1'), pg_temp.bright(), pg_temp.dani(), pg_temp.job('b1'), 'job', -31000, pg_temp.avi()),
  (pg_temp.id('0007a2'), pg_temp.bright(), pg_temp.mike(), pg_temp.job('b2'), 'job', 8500, pg_temp.avi()),
  (pg_temp.id('0007b9'), pg_temp.key_pro(), pg_temp.kim(), pg_temp.job('c1'), 'job', 5000, pg_temp.sam()),
  (pg_temp.id('0007c5'), pg_temp.lock_co(), pg_temp.jordan(), pg_temp.job('d1'), 'job', -4000, pg_temp.leo());

-- Dani's personal data in Bright Home. Her GPS points sit at 41.323323, -73.323323.
insert into jobs.job_events (business_id, job_id, from_status, to_status, user_id, lat, lng, accuracy_m, occurred_at) values
  (pg_temp.bright(), pg_temp.job('b7'), 'accepted', 'on_the_way', pg_temp.dani(), 41.323323, -73.323323, 7, now() - interval '50 minutes'),
  (pg_temp.bright(), pg_temp.job('b7'), 'on_the_way', 'arrived', pg_temp.dani(), 41.323323, -73.323323, 6, now() - interval '40 minutes');
insert into ledger.fix_requests (business_id, job_id, tech_id, reason, note) values
  (pg_temp.bright(), pg_temp.job('b7'), pg_temp.dani(), 'wrong_price', 'Dani B323 secret note');
insert into jobs.picked_places (business_id, user_id, place_id, city, postal_code, lat, lng) values
  (pg_temp.bright(), pg_temp.dani(), 'fake-323-bh', 'Brooklyn', '11215', 40.6635, -73.9826);
insert into messaging.quiet_hours (business_id, user_id, starts, ends) values
  (pg_temp.bright(), pg_temp.dani(), '22:00', '07:00');
insert into jobs.saved_filters (business_id, user_id, name, filters) values
  (pg_temp.bright(), pg_temp.dani(), 'Dani B323 filter', '{}');
insert into messaging.settings (business_id, user_id, category, enabled) values
  (pg_temp.bright(), pg_temp.dani(), 'job_offer', false);
insert into identity.invites (business_id, phone, name, tech_percent, token_hash, expires_at, invited_by) values
  (pg_temp.bright(), '+15553230011', 'Dani', 40, sha256('dani-323-link'), now() + interval '7 days', pg_temp.avi());
-- Dani's other invites: the one she joined with, one replaced, and one from Key Pro she never took.
insert into identity.invites (business_id, phone, name, tech_percent, token_hash, expires_at, invited_by,
                              used_by, used_at, deleted_at) values
  (pg_temp.bright(), '+15553230011', 'Dani', 40, sha256('dani-323-used'), now() - interval '20 days', pg_temp.avi(),
   pg_temp.dani(), now() - interval '25 days', null),
  (pg_temp.bright(), '+15553230011', 'Dani', 40, sha256('dani-323-old'), now() - interval '20 days', pg_temp.avi(),
   null, null, now() - interval '26 days'),
  (pg_temp.key_pro(), '+15553230011', 'Dani', 35, sha256('dani-323-kp'), now() + interval '7 days', pg_temp.sam(),
   null, null, null);
-- Uma's phone is gone from her user row (B232), but the Lock Co invite she joined with still has it,
-- and Key Pro invited that phone too.
insert into identity.invites (business_id, phone, name, tech_percent, token_hash, expires_at, invited_by,
                              used_by, used_at, deleted_at) values
  (pg_temp.lock_co(), '+15553230030', 'Uma', 30, sha256('uma-323-used'), now() - interval '20 days', pg_temp.leo(),
   pg_temp.uma(), now() - interval '25 days', null),
  (pg_temp.key_pro(), '+15553230030', 'Uma', 35, sha256('uma-323-kp'), now() + interval '7 days', pg_temp.sam(),
   null, null, null);
-- What Uma left behind: an email code, a session, a saved filter and a notification setting.
insert into identity.email_codes (purpose, address_hmac, ip_hmac, expires_at, user_id) values
  ('email_change', repeat('a', 64), repeat('b', 64), now() + interval '10 minutes', pg_temp.uma());
insert into auth.sessions (id, user_id) values (pg_temp.id('0006b4'), pg_temp.uma());
insert into auth.refresh_tokens (token, user_id, session_id) values ('uma-323', pg_temp.uma(), pg_temp.id('0006b4'));
insert into jobs.saved_filters (business_id, user_id, name, filters) values
  (pg_temp.lock_co(), pg_temp.uma(), 'Uma B323 filter', '{}');
insert into messaging.settings (business_id, user_id, category, enabled) values
  (pg_temp.lock_co(), pg_temp.uma(), 'job_offer', false);

-- Avi, Dani, Mike, Jordan and Sam are each signed in on one phone and hold an old refresh token.
insert into auth.sessions (id, user_id) values
  (pg_temp.id('0006a0'), pg_temp.avi()), (pg_temp.id('0006a1'), pg_temp.dani()),
  (pg_temp.id('0006a2'), pg_temp.mike()), (pg_temp.id('0006a5'), pg_temp.jordan()),
  (pg_temp.id('0006a3'), pg_temp.sam());
insert into auth.refresh_tokens (token, user_id, session_id) values
  ('avi-323', pg_temp.avi(), pg_temp.id('0006a0')), ('avi-323-old', pg_temp.avi(), null),
  ('dani-323', pg_temp.dani(), pg_temp.id('0006a1')), ('dani-323-old', pg_temp.dani(), null),
  ('mike-323', pg_temp.mike(), pg_temp.id('0006a2')), ('mike-323-old', pg_temp.mike(), null),
  ('jordan-323', pg_temp.jordan(), pg_temp.id('0006a5')), ('jordan-323-old', pg_temp.jordan(), null),
  ('sam-323', pg_temp.sam(), pg_temp.id('0006a3'));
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
create function pg_temp.read(person uuid) returns jsonb language sql as $$
  select pg_temp.call(person, 'select identity.my_account_deletion()')
$$;
create function pg_temp.delete(person uuid) returns jsonb language sql as $$
  select pg_temp.call(person, 'select identity.delete_my_account(true)')
$$;
-- One business of a read answer, by id.
create function pg_temp.shows(answer jsonb, business uuid) returns jsonb language sql as $$
  select b from jsonb_array_elements(answer -> 'businesses') b where b ->> 'business_id' = business::text
$$;

-- One person's identity fields, login and sign ins in one line.
create function pg_temp.identity(person uuid) returns text language sql as $$
  select concat_ws(' ', coalesce(u.name, '-'), coalesce(u.phone, '-'), coalesce(u.username, '-'),
                   u.deleted_at is not null,
                   coalesce((select l.email || ' ' || (l.password_hash is not null) from identity.user_logins l
                              where l.user_id = person), 'no login'),
                   (select count(*) from auth.sessions s where s.user_id = person),
                   (select count(*) from auth.refresh_tokens r where r.user_id = person::text))
    from identity.users u where u.id = person
$$;
-- Money of a business: ledger lines, settlements and their lines.
create function pg_temp.money(business uuid) returns text language sql as $$
  select concat_ws(' | ',
    (select string_agg(concat_ws(' ', e.id, e.tech_id, e.job_id, e.cents), ', ' order by e.id)
       from ledger.entries e where e.business_id = business),
    (select string_agg(concat_ws(' ', s.id, s.tech_id, s.amount_cents, s.entry_count), ', ' order by s.id)
       from ledger.settlements s where s.business_id = business),
    (select string_agg(concat_ws(' ', se.settlement_id, se.entry_id), ', ' order by se.entry_id)
       from ledger.settlement_entries se where se.business_id = business))
$$;
-- Everything this file can change, in one line.
create function pg_temp.world() returns text language sql as $$
  select concat_ws(' | ',
    (select string_agg(concat_ws(' ', b.id, b.deleted_at is null), ', ' order by b.id)
       from identity.businesses b where b.id::text like '%000323%'),
    (select string_agg(concat_ws(' ', m.business_id, m.user_id, m.role_id, m.active, m.deleted_at is null), ', '
                       order by m.business_id, m.user_id)
       from identity.memberships m where m.user_id::text like '%000323%'),
    (select string_agg(concat_ws(' ', x.business_id, x.user_id, x.erased_at), ', ' order by x.business_id, x.user_id)
       from identity.erased_members x where x.user_id::text like '%000323%'),
    (select string_agg(concat_ws(' ', j.id, j.status, j.tech_id), ', ' order by j.id)
       from jobs.jobs j where j.id::text like '%000323%'),
    (select string_agg(concat_ws(' ', o.job_id, o.tech_id, coalesce(o.answer, 'open')), ', ' order by o.job_id, o.tech_id)
       from dispatch.job_offers o where o.tech_id::text like '%000323%'),
    (select string_agg(concat_ws(' ', i.phone, i.deleted_at is null), ', ' order by i.id)
       from identity.invites i where i.phone like '+1555323%'),
    (select string_agg(concat_ws(' ', e.id, e.lat, e.lng, e.accuracy_m), ', ' order by e.id)
       from jobs.job_events e where e.user_id::text like '%000323%'),
    (select string_agg(concat_ws(' ', f.id, f.note), ', ' order by f.id)
       from ledger.fix_requests f where f.tech_id::text like '%000323%'),
    (select count(*) from jobs.picked_places p where p.user_id::text like '%000323%'),
    (select count(*) from messaging.quiet_hours q where q.user_id::text like '%000323%'),
    (select count(*) from jobs.saved_filters s where s.user_id::text like '%000323%'),
    (select count(*) from messaging.settings s where s.user_id::text like '%000323%'),
    (select count(*) from audit.log),
    (select string_agg(pg_temp.identity(u.id), ', ' order by u.id) from identity.users u
      where u.id::text like '%000323%'),
    pg_temp.money(pg_temp.bright()), pg_temp.money(pg_temp.key_pro()), pg_temp.money(pg_temp.lock_co()))
$$;
-- Which roles may run a function; null when the function does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;

-- Every call is kept by name, with what the database held right after it.
create temp table answers (name text primary key, answer jsonb, world text, audit_ids uuid[]);
create function pg_temp.keep(name text, answer jsonb) returns void language sql as $$
  insert into answers values (name, answer, pg_temp.world(), array(select id from audit.log))
$$;
create function pg_temp.kept(name text) returns answers language sql as $$
  select a from answers a where a.name = kept.name
$$;
-- Audit rows written between two kept calls.
create function pg_temp.new_audit(after_name text, upto_name text) returns setof audit.log language sql as $$
  select l.* from audit.log l
   where l.id = any ((pg_temp.kept(upto_name)).audit_ids)
     and l.id <> all ((pg_temp.kept(after_name)).audit_ids)
$$;

-- Reads and refusals, before anyone settles.
select pg_temp.keep('before', null);
-- Nothing blocks Nora: only the code answer refuses her (B391).
select pg_temp.keep('nora_false', pg_temp.call(pg_temp.nora(), 'select identity.delete_my_account(false)'));
select pg_temp.keep('nora_null', pg_temp.call(pg_temp.nora(), 'select identity.delete_my_account(null)'));
select pg_temp.keep('hal_read', pg_temp.read(pg_temp.hal()));
select pg_temp.keep('ida_delete', pg_temp.delete(pg_temp.ida()));
-- Hal's and Ida's started jobs end (canceled), else every Avi delete below is started_job.
update jobs.jobs set status = 'canceled' where id in (pg_temp.job('b5'), pg_temp.job('b6'));
select pg_temp.keep('avi_read', pg_temp.read(pg_temp.avi()));
select pg_temp.keep('avi_early', pg_temp.delete(pg_temp.avi()));
select pg_temp.keep('mike_read', pg_temp.read(pg_temp.mike()));
select pg_temp.keep('mike_delete', pg_temp.delete(pg_temp.mike()));
select pg_temp.keep('sam_read', pg_temp.read(pg_temp.sam()));
select pg_temp.keep('jordan_read', pg_temp.read(pg_temp.jordan()));

-- Avi settles Dani and Mike, so every Bright Home balance is zero.
select pg_temp.keep('settle_dani', pg_temp.call(pg_temp.avi(),
  format('select ledger.close_settlement(%L, %L)', pg_temp.bright(), pg_temp.dani())));
select pg_temp.keep('settle_mike', pg_temp.call(pg_temp.avi(),
  format('select ledger.close_settlement(%L, %L)', pg_temp.bright(), pg_temp.mike())));

select pg_temp.keep('dani_read', pg_temp.read(pg_temp.dani()));
create temp table before_dani as select
  pg_temp.identity(pg_temp.mike()) as mike, pg_temp.identity(pg_temp.avi()) as avi,
  (select to_jsonb(b) from identity.businesses b where b.id = pg_temp.bright()) as bright,
  (select to_jsonb(m) from identity.memberships m where m.user_id = pg_temp.mike()) as mike_membership,
  (select to_jsonb(m) from identity.memberships m where m.user_id = pg_temp.avi()) as avi_membership,
  pg_temp.money(pg_temp.bright()) as money;
select pg_temp.keep('dani', pg_temp.delete(pg_temp.dani()));
create temp table after_dani as select
  pg_temp.call(pg_temp.avi(), format('select ledger.balances(%L)', pg_temp.bright())) as balances,
  coalesce(to_jsonb(identity.member_name(pg_temp.bright(), pg_temp.dani())), 'null'::jsonb) as bh_name,
  pg_temp.call(pg_temp.dani(), format('select to_jsonb(identity.user_login_by_email(%L))', 'dani-b323@example.com')) as login,
  pg_temp.money(pg_temp.bright()) as money,
  pg_temp.identity(pg_temp.mike()) as mike, pg_temp.identity(pg_temp.avi()) as avi,
  (select to_jsonb(b) from identity.businesses b where b.id = pg_temp.bright()) as bright,
  (select to_jsonb(m) from identity.memberships m where m.user_id = pg_temp.mike()) as mike_membership,
  (select to_jsonb(m) from identity.memberships m where m.user_id = pg_temp.avi()) as avi_membership;
select pg_temp.keep('dani_again', pg_temp.delete(pg_temp.dani()));
select pg_temp.keep('erin', pg_temp.delete(pg_temp.erin()));
select pg_temp.keep('nora', pg_temp.delete(pg_temp.nora()));
select pg_temp.keep('sam', pg_temp.delete(pg_temp.sam()));
create temp table before_avi as select
  (select count(*)::int from jobs.jobs where business_id = pg_temp.bright()) as jobs,
  pg_temp.money(pg_temp.bright()) as money,
  array(select id from audit.log where business_id = pg_temp.bright()) as audit_ids;
select pg_temp.keep('avi', pg_temp.delete(pg_temp.avi()));
create temp table after_avi as select
  pg_temp.call(pg_temp.mike(), 'select identity.my_businesses()') as mike_businesses,
  pg_temp.call(pg_temp.jordan(), 'select identity.my_businesses()') as jordan_businesses,
  (select count(*)::int from auth.sessions s where s.user_id = pg_temp.jordan()) as jordan_sessions;
select pg_temp.keep('jordan', pg_temp.delete(pg_temp.jordan()));
select pg_temp.keep('rae_read', pg_temp.read(pg_temp.rae()));
select pg_temp.keep('rae_delete', pg_temp.delete(pg_temp.rae()));
select pg_temp.keep('olga_read', pg_temp.read(pg_temp.olga()));
select pg_temp.keep('olga_delete', pg_temp.delete(pg_temp.olga()));
select pg_temp.keep('pat_read', pg_temp.read(pg_temp.pat()));
select pg_temp.keep('uma', pg_temp.delete(pg_temp.uma()));

-- What deleting does (read)

select results_eq(
  $$select (a.answer ->> 'can_delete')::boolean, jsonb_array_length(a.answer -> 'businesses'),
           b ->> 'name', (b ->> 'closes')::boolean, b -> 'balances', (b ->> 'started_jobs')::int
      from pg_temp.kept('dani_read') a, pg_temp.shows(a.answer, pg_temp.bright()) b$$,
  $$values (true, 1, 'Bright Home', false, '[]'::jsonb, 0)$$,
  'Given Dani has no open balance and no started job, when she reads her account deletion, then canDelete is true and Bright Home shows with closes false, no balances and startedJobs 0'
);

select results_eq(
  $$select (a.answer ->> 'can_delete')::boolean, b -> 'balances'
      from pg_temp.kept('mike_read') a, pg_temp.shows(a.answer, pg_temp.bright()) b$$,
  $$values (false, jsonb_build_array(jsonb_build_object('tech_id', pg_temp.mike(), 'tech_name', 'Mike', 'balance_cents', 8500)))$$,
  'Given Dani is owed $85 by Bright Home, when she reads her account deletion, then Bright Home shows one balance with her id and 8500 cents and canDelete is false'
);

select results_eq(
  $$select (a.answer ->> 'can_delete')::boolean, (b ->> 'started_jobs')::int, b -> 'balances'
      from pg_temp.kept('hal_read') a, pg_temp.shows(a.answer, pg_temp.bright()) b$$,
  $$values (false, 1, '[]'::jsonb)$$,
  'Given Dani has a job on the way in Bright Home, when she reads her account deletion, then Bright Home shows startedJobs 1 and canDelete is false'
);

select results_eq(
  $$select (a.answer ->> 'can_delete')::boolean, (b ->> 'closes')::boolean,
           (select jsonb_agg(jsonb_build_object('tech_id', x ->> 'tech_id', 'cents', (x ->> 'balance_cents')::int)
                             order by x ->> 'tech_id')
              from jsonb_array_elements(b -> 'balances') x)
      from pg_temp.kept('avi_read') a, pg_temp.shows(a.answer, pg_temp.bright()) b$$,
  $$values (false, true, jsonb_build_array(
      jsonb_build_object('tech_id', pg_temp.dani()::text, 'cents', -31000),
      jsonb_build_object('tech_id', pg_temp.mike()::text, 'cents', 8500)))$$,
  'Given Avi is the sole owner of Bright Home where Dani owes $310 and Mike is owed $85, when Avi reads his account deletion, then Bright Home shows closes true with both balances, Dani -31000 and Mike 8500, and canDelete is false'
);

select results_eq(
  $$select a.answer ? 'businesses', (b ->> 'closes')::boolean, b -> 'balances'
      from pg_temp.kept('sam_read') a, pg_temp.shows(a.answer, pg_temp.key_pro()) b$$,
  $$values (true, false, '[]'::jsonb)$$,
  'Given Sam owns Key Pro with Lee, a co-owner, when Sam reads his account deletion, then Key Pro shows closes false and only Sam''s own balance'
);

select results_eq(
  $$select a.answer ? 'businesses', pg_temp.shows(a.answer, pg_temp.lock_co()) is null
      from pg_temp.kept('jordan_read') a$$,
  $$values (true, true)$$,
  'Given Jordan left Lock Co owing $40, when he reads his account deletion, then Lock Co is not listed'
);

select results_eq(
  $$select (select jsonb_agg(b ->> 'name' order by n) from jsonb_array_elements(a.answer -> 'businesses') with ordinality x (b, n))
      from pg_temp.kept('jordan_read') a$$,
  $$values ('["Bright Home", "Key Pro"]'::jsonb)$$,
  'Given Jordan is in Key Pro and Bright Home, when he reads his account deletion, then both show, by name'
);

-- Delete

select results_eq(
  $$select a.answer ->> 'outcome', a.answer ->> 'deleted_at' is not null, a.answer -> 'closed_business_ids'
      from pg_temp.kept('dani') a$$,
  $$values ('deleted', true, '[]'::jsonb)$$,
  'Given Dani can delete, when she deletes her account, then she gets 200 with deletedAt and no closed businesses'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', pg_temp.identity(pg_temp.dani())$$,
  $$values ('deleted', '- - - t no login 0 0')$$,
  'Given Dani deleted her account, when the database is read, then her name, phone and username are null, her user row is soft deleted, her login email and password are gone and she has no session or refresh token'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', login from after_dani$$,
  $$values ('deleted', 'null'::jsonb)$$,
  'Given Dani deleted her account, when she logs in with her email and password, then the login fails as a wrong login'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', a.bh_name,
           (select count(*)::int from ledger.entries where tech_id = pg_temp.dani()),
           (select string_agg(j.id::text, ', ' order by j.id) from jobs.jobs j where j.tech_id = pg_temp.dani()),
           (select coalesce(bool_and(b ->> 'tech_name' is null), true)
              from jsonb_array_elements(case when jsonb_typeof(a.balances) = 'array' then a.balances else '[]' end) b
             where b ->> 'tech_id' = pg_temp.dani()::text)
      from after_dani a$$,
  $$values ('deleted', 'null'::jsonb, 1, pg_temp.job('b1') || ', ' || pg_temp.job('b7'), true)$$,
  'Given Dani deleted her account, when the owner of Bright Home reads balances, ledger lines and jobs, then her rows stay with techName null ("Removed person")'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome',
           (select string_agg(concat_ws(' ', l.business_id, l.actor_user_id, l.before is null, l.after is null), ', ')
              from pg_temp.new_audit('dani_read', 'dani') l where l.action = 'account.delete'),
           (select count(*)::int from pg_temp.new_audit('dani_read', 'dani') l
             -- Clock times go first, or a timestamp like 12:00:41.32 reads as a GPS leak.
             where regexp_replace(concat(l.before::text, ' ', l.after::text),
                     '[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?', '', 'g') ~* any (array[
               '41\.32', '73\.32', '40\.66', 'fake-323', 'Dani', '555323', 'dani\.b', 'b323@example',
               'argon2', 'secret note', 'B323 filter'])),
           a.money = b.money
      from after_dani a, before_dani b$$,
  $$values ('deleted', pg_temp.bright() || ' ' || pg_temp.dani() || ' t t', 0, true)$$,
  'Given Dani deleted her account, when audit.log is read, then each business she was in, except one her owner already erased her from, has an account.delete row with her id as actor and no personal values, and the ledger rows are unchanged'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome',
           (select count(*) filter (where e.lat is not null or e.lng is not null or e.accuracy_m is not null)
                   || ' of ' || (count(*) >= 2)
              from jobs.job_events e where e.user_id = pg_temp.dani()),
           (select note from ledger.fix_requests where tech_id = pg_temp.dani()),
           (select count(*)::int from jobs.picked_places where user_id = pg_temp.dani()),
           (select count(*)::int from messaging.quiet_hours where user_id = pg_temp.dani()),
           (select count(*)::int from jobs.saved_filters where user_id = pg_temp.dani() and deleted_at is null),
           (select count(*)::int from messaging.settings where user_id = pg_temp.dani()),
           (select count(*)::int from identity.invites where phone = '+15553230011' and deleted_at is null and used_at is null)$$,
  $$values ('deleted', '0 of true', null::text, 0, 0, 0, 0, 0)$$,
  'Given Dani deleted her account, when the database is read, then her GPS points, fix request notes, picked places, quiet hours, saved filters and notification settings are gone and her open invites are canceled'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome',
           (select status || ' ' || coalesce(tech_id::text, 'no tech') from jobs.jobs where id = pg_temp.job('b3')),
           (select answer is not null from dispatch.job_offers where job_id = pg_temp.job('b4') and tech_id = pg_temp.dani())$$,
  $$values ('deleted', 'new no tech', true)$$,
  'Given Dani has an accepted job not started and a waiting offer, when she deletes her account, then the job is Unassigned and the offer is closed'
);

select results_eq(
  $$select (pg_temp.kept('jordan')).answer ->> 'outcome',
           (select count(*)::int from identity.erased_members where business_id = pg_temp.lock_co() and user_id = pg_temp.jordan()),
           coalesce(to_jsonb(identity.member_name(pg_temp.lock_co(), pg_temp.jordan())), 'null'::jsonb)$$,
  $$values ('deleted', 1, 'null'::jsonb)$$,
  'Given Jordan left Lock Co, when he deletes his account, then he is erased in Lock Co too and reads as "Removed person" there'
);

select results_eq(
  $$select (pg_temp.kept('mike_delete')).answer, (pg_temp.kept('mike_delete')).world = (pg_temp.kept('mike_read')).world$$,
  $$values ('{"outcome": "open_balance"}'::jsonb, true)$$,
  'Given Dani is owed $85 by Bright Home, when she deletes her account, then she gets 409 open_balance and nothing changes'
);

select results_eq(
  $$select (pg_temp.kept('ida_delete')).answer, (pg_temp.kept('ida_delete')).world = (pg_temp.kept('hal_read')).world$$,
  $$values ('{"outcome": "started_job"}'::jsonb, true)$$,
  'Given Dani has a job arrived, when she deletes her account, then she gets 409 started_job and nothing changes'
);

select results_eq(
  $$select a.answer ->> 'outcome', a.answer ->> 'deleted_at' = d.answer ->> 'deleted_at',
           a.answer -> 'closed_business_ids', a.world = d.world
      from pg_temp.kept('dani_again') a, pg_temp.kept('dani') d$$,
  $$values ('deleted', true, '[]'::jsonb, true)$$,
  'Given Dani deleted her account and her token is still valid, when she sends delete again, then she gets the same deletedAt and nothing is written'
);

select results_eq(
  $$select (pg_temp.kept('nora')).answer ->> 'outcome',
           (select string_agg(concat_ws(' ', coalesce(l.business_id::text, 'no business'), l.actor_user_id), ', ')
              from pg_temp.new_audit('erin', 'nora') l where l.action = 'account.delete')$$,
  $$values ('deleted', 'no business ' || pg_temp.nora())$$,
  'Given a person with no business, when they delete their account, then they get 200 and one account.delete audit row with no business'
);

select results_eq(
  $$select (pg_temp.kept('erin')).answer ->> 'outcome',
           (select string_agg(x.erased_at::text, ', ') from identity.erased_members x
             where x.business_id = pg_temp.bright() and x.user_id = pg_temp.erin()) = (now() - interval '2 days')::text,
           (select count(*)::int from pg_temp.new_audit('dani_again', 'erin') l
             where l.business_id = pg_temp.bright() and l.action = 'account.delete'),
           (select count(*)::int from identity.erased_members x
             where x.business_id = pg_temp.key_pro() and x.user_id = pg_temp.erin())$$,
  $$values ('deleted', true, 0, 1)$$,
  'Given the owner erased Dani in Bright Home before, when Dani deletes her account, then Bright Home is not erased again, gets no account.delete row, and her erase time there stays'
);

-- Sole owner: the business closes

select results_eq(
  $$select a.answer ->> 'outcome', a.answer -> 'closed_business_ids',
           (select deleted_at is not null from identity.businesses where id = pg_temp.bright()),
           (select count(*)::int from pg_temp.new_audit('sam', 'avi') l
             where l.business_id = pg_temp.bright() and l.action = 'business.close'
               and l.actor_user_id = pg_temp.avi())
      from pg_temp.kept('avi') a$$,
  $$values ('deleted', jsonb_build_array(pg_temp.bright()), true, 1)$$,
  'Given Avi is the sole owner of Bright Home and every balance is settled, when he deletes his account, then he gets 200 with Bright Home in closedBusinessIds and Bright Home is soft deleted with a business.close audit row'
);

select results_eq(
  $$select (pg_temp.kept('avi')).answer ->> 'outcome', mike_businesses,
           (select count(*)::int from auth.sessions where user_id = pg_temp.mike()),
           (select count(*)::int from auth.refresh_tokens where user_id = pg_temp.mike()::text)
      from after_avi$$,
  $$values ('deleted', '[]'::jsonb, 0, 0)$$,
  'Given Avi closed Bright Home by deleting his account, when Dani, in no other business, calls the API, then her sessions are gone and Bright Home is not in her businesses'
);

select results_eq(
  $$select (pg_temp.kept('avi')).answer ->> 'outcome',
           (select jsonb_agg(b ->> 'name') from jsonb_array_elements(jordan_businesses) b),
           jordan_sessions
      from after_avi$$,
  $$values ('deleted', '["Key Pro"]'::jsonb, 1)$$,
  'Given Avi closed Bright Home and Jordan is still in Key Pro, when Jordan calls the API, then his session stays and he sees Key Pro only'
);

select results_eq(
  $$select (pg_temp.kept('avi')).answer ->> 'outcome',
           (select count(*)::int from jobs.jobs where business_id = pg_temp.bright()) = b.jobs,
           pg_temp.money(pg_temp.bright()) = b.money,
           (select count(*)::int from audit.log where id = any (b.audit_ids)) = cardinality(b.audit_ids)
      from before_avi b$$,
  $$values ('deleted', true, true, true)$$,
  'Given Avi closed Bright Home, when the database is read, then its jobs, ledger and audit rows are all still there'
);

select results_eq(
  $$select (pg_temp.kept('avi_early')).answer, (pg_temp.kept('avi_early')).world = (pg_temp.kept('avi_read')).world$$,
  $$values ('{"outcome": "open_balance"}'::jsonb, true)$$,
  'Given Avi is the sole owner of Bright Home where Dani owes $310, when he deletes his account, then he gets 409 open_balance and nothing changes'
);

select results_eq(
  $$select (pg_temp.kept('sam')).answer ->> 'outcome',
           (select deleted_at is null from identity.businesses where id = pg_temp.key_pro()),
           (select m.active and m.deleted_at is null and r.key = 'owner'
              from identity.memberships m join identity.roles r on r.id = m.role_id
             where m.business_id = pg_temp.key_pro() and m.user_id = pg_temp.lee()),
           coalesce(to_jsonb(identity.member_name(pg_temp.key_pro(), pg_temp.sam())), 'null'::jsonb)$$,
  $$values ('deleted', true, true, 'null'::jsonb)$$,
  'Given Sam owns Key Pro with Lee, when Sam deletes his account, then Key Pro stays open, Lee still manages it and Sam reads as "Removed person" there'
);

-- Permissions

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome',
           a.mike = b.mike, a.avi = b.avi, a.bright = b.bright,
           a.mike_membership = b.mike_membership, a.avi_membership = b.avi_membership
      from before_dani b, after_dani a$$,
  $$values ('deleted', true, true, true, true, true)$$,
  'Given Dani, when she deletes her account, then only her rows change: Mike, Avi and Bright Home are unchanged'
);

select results_eq(
  $$select a.answer ? 'businesses', pg_temp.shows(a.answer, pg_temp.key_pro()) is null,
           (select count(*)::int from jsonb_array_elements(a.answer -> 'businesses') b,
                   jsonb_array_elements(b -> 'balances') x
             where x ->> 'tech_id' = pg_temp.kim()::text)
      from pg_temp.kept('avi_read') a$$,
  $$values (true, true, 0)$$,
  'Given Avi reads his account deletion, when Key Pro has open balances, then none of Key Pro shows (he is not in it)'
);

select results_eq(
  $$select pg_temp.runners('identity.delete_my_account(boolean)'), pg_temp.runners('identity.my_account_deletion()'),
           pg_temp.runners('identity.erase_member_data(uuid,uuid,timestamptz,timestamptz)'),
           pg_temp.runners('identity.account_deletion(uuid)')$$,
  $$values (array['jovi_api'], array['jovi_api'], '{}'::text[], '{}'::text[])$$,
  'Given the definer, when anon, authenticated or service_role run identity.delete_my_account or identity.erase_member_data, then they are refused'
);

select results_eq(
  $$select pg_temp.runners('identity.erase_member(uuid,uuid)'),
           coalesce((select p.prosrc like '%identity.erase_member_data(%' from pg_proc p
                      where p.oid = to_regprocedure('identity.erase_member(uuid,uuid)')), false)$$,
  $$values (array['jovi_api'], true)$$,
  'Given the owner erases a tech with eraseMember (B232), when the erase now runs on identity.erase_member_data, then the B232 and B305 tests still pass'
);

-- One rule for read and delete, invites, a retry that still cleans (review of #618)

select results_eq(
  $$select (a.answer ->> 'can_delete')::boolean, b ->> 'name', (b ->> 'closes')::boolean, b -> 'balances',
           (b ->> 'started_jobs')::int
      from pg_temp.kept('rae_read') a, pg_temp.shows(a.answer, pg_temp.door_co()) b$$,
  $$values (false, 'Door Co', false, '[]'::jsonb, 1)$$,
  'Given Dani left Door Co with a job still arrived, when she reads her account deletion, then Door Co shows startedJobs 1 and canDelete is false'
);

select results_eq(
  $$select (pg_temp.kept('rae_delete')).answer, (pg_temp.kept('rae_delete')).world = (pg_temp.kept('rae_read')).world$$,
  $$values ('{"outcome": "started_job"}'::jsonb, true)$$,
  'Given Dani left Door Co with a job still arrived, when she deletes her account, then she gets 409 started_job and nothing changes'
);

select results_eq(
  $$select (a.answer ->> 'can_delete')::boolean, (b ->> 'closes')::boolean, (b ->> 'started_jobs')::int
      from pg_temp.kept('olga_read') a, pg_temp.shows(a.answer, pg_temp.door_co()) b$$,
  $$values (false, true, 2)$$,
  'Given Olga is the sole owner of Door Co where Tom has a job on the way, when she reads her account deletion, then Door Co shows closes true with every started job there and canDelete is false'
);

select results_eq(
  $$select (pg_temp.kept('olga_delete')).answer, (pg_temp.kept('olga_delete')).world = (pg_temp.kept('olga_read')).world$$,
  $$values ('{"outcome": "started_job"}'::jsonb, true)$$,
  'Given Olga is the sole owner of Door Co where Tom has a job on the way, when she deletes her account, then she gets 409 started_job and nothing changes'
);

select results_eq(
  $$select (o.closes)::boolean, (p.closes)::boolean, (p.started_jobs)::int, (pa.answer ->> 'can_delete')::boolean
      from pg_temp.kept('olga_read') oa, pg_temp.kept('pat_read') pa,
           jsonb_to_record(pg_temp.shows(oa.answer, pg_temp.door_co())) o (closes text),
           jsonb_to_record(pg_temp.shows(pa.answer, pg_temp.door_co())) p (closes text, started_jobs text)$$,
  $$values (true, false, 0, true)$$,
  'Given Pat is an owner of Door Co who is turned off, when Olga and Pat read their account deletion, then Pat does not count as a co-owner (Door Co closes with Olga) and Door Co does not close with Pat'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome',
           (select count(*)::int from identity.invites i
             where i.phone = '+15553230011' or i.name = 'Dani'),
           (select string_agg(concat_ws(' ', i.name is null, i.phone is null, i.deleted_at is not null or i.used_at is not null),
                              ', ' order by i.token_hash)
              from identity.invites i
             where i.token_hash in (sha256('dani-323-link'), sha256('dani-323-used'), sha256('dani-323-old'),
                                    sha256('dani-323-kp')))$$,
  $$values ('deleted', 0, 't t t, t t t, t t t, t t t')$$,
  'Given Dani was invited to Bright Home (used and replaced) and to Key Pro (never joined), when she deletes her account, then every invite to her keeps no name and no phone and none is still open'
);

select results_eq(
  $$select a.answer ->> 'outcome', (a.answer ->> 'deleted_at')::timestamptz = now() - interval '1 day',
           a.answer -> 'closed_business_ids',
           (select count(*)::int from identity.email_codes where user_id = pg_temp.uma()),
           (select count(*)::int from auth.sessions where user_id = pg_temp.uma()),
           (select count(*)::int from auth.refresh_tokens where user_id = pg_temp.uma()::text),
           (select count(*)::int from jobs.saved_filters where user_id = pg_temp.uma()),
           (select count(*)::int from messaging.settings where user_id = pg_temp.uma()),
           (select count(*)::int from identity.erased_members where business_id = pg_temp.lock_co() and user_id = pg_temp.uma())
      from pg_temp.kept('uma') a$$,
  $$values ('deleted', true, '[]'::jsonb, 0, 0, 0, 0, 0, 1)$$,
  'Given Dani''s account is already deleted but her codes, sessions, filters, settings and a business she left were not cleaned, when she sends delete, then she gets her first deletedAt and all of them are cleaned'
);

select results_eq(
  $$select string_agg(concat_ws(' ', i.name is null, i.phone is null, i.used_at is not null or i.deleted_at is not null), ', '
                    order by i.token_hash)
      from identity.invites i
     where i.token_hash in (sha256('uma-323-used'), sha256('uma-323-kp'))$$,
  $$values ('t t t, t t t')$$,
  'Given Uma''s phone was already cleared by an erase (B232) and Key Pro invited her phone, when she deletes her account, then the invite she used and the Key Pro invite keep no name and no phone and none is still open'
);

-- The emailed code (B391)

select results_eq(
  $$select f.answer, f.world = b.world, n.answer, n.world = b.world
      from pg_temp.kept('before') b, pg_temp.kept('nora_false') f, pg_temp.kept('nora_null') n$$,
  $$values ('{"outcome": "code_invalid"}'::jsonb, true, '{"outcome": "code_invalid"}'::jsonb, true)$$,
  'Given delete_my_account(code_ok), when it runs with false or null for a live person, then it answers code_invalid and writes nothing'
);

select results_eq(
  $$select pg_temp.runners('identity.delete_my_account(boolean)'), pg_temp.runners('identity.delete_my_account()')$$,
  $$values (array['jovi_api'], '{}'::text[])$$,
  'Given the functions, when anon, authenticated or service_role run delete_my_account(code_ok), or jovi_api runs delete_my_account() with no argument, then they are refused'
);

select * from finish();
rollback;
