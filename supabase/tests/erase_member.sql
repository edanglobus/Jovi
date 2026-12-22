-- B232 acceptance: a tech's deletion request goes through the owner. identity.erase_member erases
-- the person's GPS points and personal fields in one business and ends their membership; money,
-- jobs and ledger lines stay and read as a removed person (no name). Identity fields go too when
-- the business was the person's last one. Spec: agent-os/specs/2026-12-19-2300-tech-deletion-request
-- The API calls identity.erase_member as the role jovi_api, with the caller's token claims set.
-- Calls go through a pg_temp helper that catches errors, so each test fails on its own.
-- Stand ins: the spec says "Dani" for every tech. Here Dani is also active in Lock Co; Sam's only
-- business is Key Pro; Tess is turned off in Lock Co; Lena left Lock Co earlier; Vic is turned off
-- in Key Pro; Rex left Key Pro earlier; Hal and Ida hold started jobs; Otto is another tech; Cara
-- co-owns Key Pro; Pat is only in Lock Co.
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

-- Ids: everything ends in 000232xxxxxx. Businesses 00000x, people 0001xx, jobs 0002xx, roles
-- 0003xx, customers and job types 0004xx, memberships 0005xx, sessions 0006xx.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000232' || s)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.lock_co() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
create function pg_temp.olivia() returns uuid language sql immutable as $$ select pg_temp.id('0001a0') $$;
create function pg_temp.dani() returns uuid language sql immutable as $$ select pg_temp.id('0001a1') $$;
create function pg_temp.sam() returns uuid language sql immutable as $$ select pg_temp.id('0001a2') $$;
create function pg_temp.tess() returns uuid language sql immutable as $$ select pg_temp.id('0001a3') $$;
create function pg_temp.lena() returns uuid language sql immutable as $$ select pg_temp.id('0001a4') $$;
create function pg_temp.vic() returns uuid language sql immutable as $$ select pg_temp.id('0001a5') $$;
create function pg_temp.rex() returns uuid language sql immutable as $$ select pg_temp.id('0001a6') $$;
create function pg_temp.hal() returns uuid language sql immutable as $$ select pg_temp.id('0001a7') $$;
create function pg_temp.ida() returns uuid language sql immutable as $$ select pg_temp.id('0001a8') $$;
create function pg_temp.otto() returns uuid language sql immutable as $$ select pg_temp.id('0001a9') $$;
create function pg_temp.cara() returns uuid language sql immutable as $$ select pg_temp.id('0001aa') $$;
create function pg_temp.leo() returns uuid language sql immutable as $$ select pg_temp.id('0001b0') $$;
create function pg_temp.pat() returns uuid language sql immutable as $$ select pg_temp.id('0001b1') $$;
create function pg_temp.job(n text) returns uuid language sql immutable as $$ select pg_temp.id('0002' || n) $$;
create function pg_temp.dani_kp() returns uuid language sql immutable as $$ select pg_temp.id('0005a1') $$;

-- Fixtures, written as the database owner.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id('0001' || p), '+1555232' || n, now()
    from (values ('a0', '0010'), ('a1', '0011'), ('a2', '0012'), ('a3', '0013'), ('a4', '0014'),
                 ('a5', '0015'), ('a6', '0016'), ('a7', '0017'), ('a8', '0018'), ('a9', '0019'),
                 ('aa', '0020'), ('b0', '0030'), ('b1', '0031')) v (p, n);
insert into identity.users (id, phone, name, username) values
  (pg_temp.olivia(), '+15552320010', 'Olivia', null),
  (pg_temp.dani(), '+15552320011', 'Dani', 'dani.k'),
  (pg_temp.sam(), '+15552320012', 'Sam', 'sam.k'),
  (pg_temp.tess(), '+15552320013', 'Tess', 'tess.k'),
  (pg_temp.lena(), '+15552320014', 'Lena', 'lena.k'),
  (pg_temp.vic(), '+15552320015', 'Vic', 'vic.k'),
  (pg_temp.rex(), '+15552320016', 'Rex', 'rex.k'),
  (pg_temp.hal(), '+15552320017', 'Hal', null),
  (pg_temp.ida(), '+15552320018', 'Ida', null),
  (pg_temp.otto(), '+15552320019', 'Otto', null),
  (pg_temp.cara(), '+15552320020', 'Cara', null),
  (pg_temp.leo(), '+15552320030', 'Leo', null),
  (pg_temp.pat(), '+15552320031', 'Pat', null);
insert into identity.user_logins (user_id, email, password_hash) values
  (pg_temp.dani(), 'dani-b232@example.com', '$argon2id$v=19$m=19456,t=2,p=1$dani'),
  (pg_temp.sam(), 'sam-b232@example.com', '$argon2id$v=19$m=19456,t=2,p=1$sam'),
  (pg_temp.tess(), 'tess-b232@example.com', '$argon2id$v=19$m=19456,t=2,p=1$tess'),
  (pg_temp.lena(), 'lena-b232@example.com', '$argon2id$v=19$m=19456,t=2,p=1$lena'),
  (pg_temp.vic(), 'vic-b232@example.com', '$argon2id$v=19$m=19456,t=2,p=1$vic'),
  (pg_temp.rex(), 'rex-b232@example.com', '$argon2id$v=19$m=19456,t=2,p=1$rex');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.key_pro(), 'Key Pro', 'America/New_York', 40),
  (pg_temp.lock_co(), 'Lock Co', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('0003ad'), pg_temp.key_pro(), 'owner', 'Owner'),
  (pg_temp.id('0003ae'), pg_temp.key_pro(), 'technician', 'Technician'),
  (pg_temp.id('0003bd'), pg_temp.lock_co(), 'owner', 'Owner'),
  (pg_temp.id('0003be'), pg_temp.lock_co(), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select b, r, key from identity.permissions,
    (values (pg_temp.key_pro(), pg_temp.id('0003ad')), (pg_temp.lock_co(), pg_temp.id('0003bd'))) o (b, r)
  union all
  select b, r, k from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k,
    (values (pg_temp.key_pro(), pg_temp.id('0003ae')), (pg_temp.lock_co(), pg_temp.id('0003be'))) t (b, r);
insert into identity.memberships (id, business_id, user_id, role_id, tech_percent, active, deleted_at) values
  (pg_temp.id('0005a0'), pg_temp.key_pro(), pg_temp.olivia(), pg_temp.id('0003ad'), null, true, null),
  (pg_temp.dani_kp(), pg_temp.key_pro(), pg_temp.dani(), pg_temp.id('0003ae'), 30, true, null),
  (pg_temp.id('0005a2'), pg_temp.key_pro(), pg_temp.sam(), pg_temp.id('0003ae'), 30, true, null),
  (pg_temp.id('0005a3'), pg_temp.key_pro(), pg_temp.tess(), pg_temp.id('0003ae'), 30, true, null),
  (pg_temp.id('0005a4'), pg_temp.key_pro(), pg_temp.lena(), pg_temp.id('0003ae'), 30, true, null),
  (pg_temp.id('0005a5'), pg_temp.key_pro(), pg_temp.vic(), pg_temp.id('0003ae'), 30, false, null),
  (pg_temp.id('0005a6'), pg_temp.key_pro(), pg_temp.rex(), pg_temp.id('0003ae'), 30, false, now() - interval '3 days'),
  (pg_temp.id('0005a7'), pg_temp.key_pro(), pg_temp.hal(), pg_temp.id('0003ae'), 30, true, null),
  (pg_temp.id('0005a8'), pg_temp.key_pro(), pg_temp.ida(), pg_temp.id('0003ae'), 30, true, null),
  (pg_temp.id('0005a9'), pg_temp.key_pro(), pg_temp.otto(), pg_temp.id('0003ae'), 30, true, null),
  (pg_temp.id('0005aa'), pg_temp.key_pro(), pg_temp.cara(), pg_temp.id('0003ad'), null, true, null),
  (pg_temp.id('0005b0'), pg_temp.lock_co(), pg_temp.leo(), pg_temp.id('0003bd'), null, true, null),
  (pg_temp.id('0005b1'), pg_temp.lock_co(), pg_temp.dani(), pg_temp.id('0003be'), 35, true, null),
  (pg_temp.id('0005b3'), pg_temp.lock_co(), pg_temp.tess(), pg_temp.id('0003be'), 35, false, null),
  (pg_temp.id('0005b4'), pg_temp.lock_co(), pg_temp.lena(), pg_temp.id('0003be'), 35, false, now() - interval '5 days'),
  (pg_temp.id('0005b5'), pg_temp.lock_co(), pg_temp.pat(), pg_temp.id('0003be'), 35, true, null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0004e1'), pg_temp.key_pro(), 'car_lockout', 'Car lockout', 'car', 30),
  (pg_temp.id('0004e2'), pg_temp.lock_co(), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0004f1'), pg_temp.key_pro(), '+15552323333', 'Carla', '1 Main St', 7),
  (pg_temp.id('0004f2'), pg_temp.lock_co(), '+15552323334', 'Cody', '2 Main St', 2);

-- Jobs, written straight in their state. Key Pro: c1 accepted (Dani, by offer) | c2, c5, c6 done
-- (Dani) | c3 on the way (Hal) | c4 arrived (Ida) | c7 offered (Dani waiting) | c8 done (Dani,
-- soft deleted) | c9 done (Vic) | ca done (Rex). Lock Co: d1 done (Dani).
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       accepted_at, closed_at, closed_by, created_by, deleted_at, amount_cents,
                       payment_method, paid_to, tech_percent, tech_share_cents, business_share_cents)
  select pg_temp.job(j.n), j.business, j.customer, j.job_type, j.status, j.tech,
         '1 Main St, Austin', false, case when j.tech is not null then now() end,
         case when j.status = 'done' then now() end,
         case when j.status = 'done' then j.owner end,
         j.owner, case when j.n = 'c8' then now() end,
         m.amount, m.method, m.paid_to, m.percent, m.tech_share, m.business_share
    from (values
      ('c1', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'accepted', pg_temp.dani(), pg_temp.olivia()),
      ('c2', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'done', pg_temp.dani(), pg_temp.olivia()),
      ('c3', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'on_the_way', pg_temp.hal(), pg_temp.olivia()),
      ('c4', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'arrived', pg_temp.ida(), pg_temp.olivia()),
      ('c5', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'done', pg_temp.dani(), pg_temp.olivia()),
      ('c6', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'done', pg_temp.dani(), pg_temp.olivia()),
      ('c7', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'offered', null, pg_temp.olivia()),
      ('c8', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'done', pg_temp.dani(), pg_temp.olivia()),
      ('c9', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'done', pg_temp.vic(), pg_temp.olivia()),
      ('ca', pg_temp.key_pro(), pg_temp.id('0004f1'), pg_temp.id('0004e1'), 'done', pg_temp.rex(), pg_temp.olivia()),
      ('d1', pg_temp.lock_co(), pg_temp.id('0004f2'), pg_temp.id('0004e2'), 'done', pg_temp.dani(), pg_temp.leo())
    ) as j (n, business, customer, job_type, status, tech, owner)
    left join (values (10000, 'card', 'business', 30, 3000, 7000))
      as m (amount, method, paid_to, percent, tech_share, business_share)
      on j.status = 'done' and j.business = pg_temp.key_pro();
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, answer, answered_at) values
  (pg_temp.key_pro(), pg_temp.job('c1'), pg_temp.dani(), pg_temp.olivia(), 'accepted', now()),
  (pg_temp.key_pro(), pg_temp.job('c7'), pg_temp.dani(), pg_temp.olivia(), null, null);

-- GPS points. Dani's Key Pro points sit at 41.123456, -73.654321 so a leak is easy to find.
insert into jobs.job_events (business_id, job_id, from_status, to_status, user_id, lat, lng, accuracy_m, occurred_at)
  select b, pg_temp.job(n), f, t, u, la, ln, acc, now() - (k || ' minutes')::interval
    from (values
      (pg_temp.key_pro(), 'c2', 'accepted', 'on_the_way', pg_temp.otto(), 40.5, -73.5, 9, 60),
      (pg_temp.key_pro(), 'c2', 'accepted', 'on_the_way', pg_temp.dani(), 41.123456, -73.654321, 7, 50),
      (pg_temp.key_pro(), 'c2', 'on_the_way', 'arrived', pg_temp.dani(), 41.123456, -73.654321, 6, 40),
      (pg_temp.key_pro(), 'c5', 'on_the_way', 'arrived', pg_temp.dani(), 41.123456, -73.654321, 5, 30),
      (pg_temp.key_pro(), 'c6', 'on_the_way', 'arrived', pg_temp.dani(), 41.123456, -73.654321, 4, 20),
      (pg_temp.key_pro(), 'c8', 'on_the_way', 'arrived', pg_temp.dani(), 41.123456, -73.654321, 3, 10),
      (pg_temp.key_pro(), 'c9', 'on_the_way', 'arrived', pg_temp.vic(), 42.5, -72.5, 3, 10),
      (pg_temp.key_pro(), 'ca', 'on_the_way', 'arrived', pg_temp.rex(), 43.5, -71.5, 3, 10),
      (pg_temp.lock_co(), 'd1', 'on_the_way', 'arrived', pg_temp.dani(), 29.75, -95.25, 8, 10)
    ) as e (b, n, f, t, u, la, ln, acc, k);

-- Money. Dani's c5 line (-3000) is settled; c2 (+500) and c6 (+1200) are not: balance 1700.
insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents, created_by) values
  (pg_temp.id('0007a1'), pg_temp.key_pro(), pg_temp.dani(), pg_temp.job('c5'), 'job', -3000, pg_temp.olivia()),
  (pg_temp.id('0007a2'), pg_temp.key_pro(), pg_temp.dani(), pg_temp.job('c6'), 'job', 1200, pg_temp.olivia()),
  (pg_temp.id('0007a3'), pg_temp.key_pro(), pg_temp.dani(), pg_temp.job('c2'), 'job', 500, pg_temp.olivia());
insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count) values
  (pg_temp.id('0008a1'), pg_temp.key_pro(), pg_temp.dani(), -3000, 1);
insert into ledger.settlement_entries (business_id, settlement_id, entry_id) values
  (pg_temp.key_pro(), pg_temp.id('0008a1'), pg_temp.id('0007a1'));

-- Personal values in both businesses: a fix request note, a picked place and quiet hours.
insert into ledger.fix_requests (business_id, job_id, tech_id, reason, note) values
  (pg_temp.key_pro(), pg_temp.job('c6'), pg_temp.dani(), 'wrong_price', 'Dani KP secret note'),
  (pg_temp.lock_co(), pg_temp.job('d1'), pg_temp.dani(), 'wrong_price', 'Dani LC note');
insert into jobs.picked_places (business_id, user_id, place_id, city, postal_code, lat, lng) values
  (pg_temp.key_pro(), pg_temp.dani(), 'fake-232-kp', 'Brooklyn', '11215', 40.6635, -73.9826),
  (pg_temp.lock_co(), pg_temp.dani(), 'fake-232-lc', 'Houston', '77002', 29.7604, -95.3698);
insert into messaging.quiet_hours (business_id, user_id, starts, ends) values
  (pg_temp.key_pro(), pg_temp.dani(), '22:00', '07:00'),
  (pg_temp.lock_co(), pg_temp.dani(), '23:00', '06:00');

-- An open Key Pro invite for Dani's phone.
insert into identity.invites (business_id, phone, name, tech_percent, token_hash, expires_at, invited_by) values
  (pg_temp.key_pro(), '+15552320011', 'Dani', 30, sha256('dani-232-link'), now() + interval '7 days', pg_temp.olivia());

-- Dani, Sam, Tess and Lena are each signed in on one phone and hold an old refresh token.
insert into auth.sessions (id, user_id) values
  (pg_temp.id('0006a1'), pg_temp.dani()), (pg_temp.id('0006a2'), pg_temp.sam()),
  (pg_temp.id('0006a3'), pg_temp.tess()), (pg_temp.id('0006a4'), pg_temp.lena());
insert into auth.refresh_tokens (token, user_id, session_id) values
  ('dani-232', pg_temp.dani(), pg_temp.id('0006a1')), ('dani-232-old', pg_temp.dani(), null),
  ('sam-232', pg_temp.sam(), pg_temp.id('0006a2')), ('sam-232-old', pg_temp.sam(), null),
  ('tess-232', pg_temp.tess(), pg_temp.id('0006a3')), ('tess-232-old', pg_temp.tess(), null),
  ('lena-232', pg_temp.lena(), pg_temp.id('0006a4')), ('lena-232-old', pg_temp.lena(), null);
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
create function pg_temp.erase(caller uuid, business uuid, person uuid) returns jsonb language sql as $$
  select pg_temp.call(caller, format('select identity.erase_member(%L, %L)', business, person))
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
  select status || ' ' || coalesce(tech_id::text, 'no tech') from jobs.jobs where id = pg_temp.job(n)
$$;
-- One person's identity fields, login and sign ins in one line.
create function pg_temp.identity(person uuid) returns text language sql as $$
  select concat_ws(' ', coalesce(u.name, '-'), coalesce(u.phone, '-'), coalesce(u.username, '-'),
                   u.deleted_at is not null,
                   coalesce((select l.email || ' ' || (l.password_hash is not null) from identity.user_logins l
                              where l.user_id = person), 'no login'),
                   (select count(*) from auth.sessions s where s.user_id = person),
                   (select count(*) from auth.refresh_tokens r where r.user_id = person::text),
                   coalesce((select a.phone from auth.users a where a.id = person), 'no auth phone'))
    from identity.users u where u.id = person
$$;
-- The points of one person's events in one business, as "lat lng accuracy" lines.
create function pg_temp.points(person uuid, business uuid) returns text language sql as $$
  select coalesce(string_agg(concat_ws(' ', coalesce(e.lat::text, '-'), coalesce(e.lng::text, '-'),
                                       coalesce(e.accuracy_m::text, '-')), ', ' order by e.occurred_at), 'none')
    from jobs.job_events e where e.user_id = person and e.business_id = business
$$;
-- Every event of a business without its point.
create function pg_temp.event_rows(business uuid) returns text language sql as $$
  select string_agg(concat_ws(' ', e.id, e.job_id, e.from_status, e.to_status, e.user_id, e.occurred_at), ', '
                    order by e.id)
    from jobs.job_events e where e.business_id = business
$$;
-- Money of a business: ledger lines, settlements and their lines, done jobs' amount and tech.
create function pg_temp.money(business uuid) returns text language sql as $$
  select concat_ws(' | ',
    (select string_agg(concat_ws(' ', e.id, e.tech_id, e.job_id, e.cents), ', ' order by e.id)
       from ledger.entries e where e.business_id = business),
    (select string_agg(concat_ws(' ', s.id, s.tech_id, s.amount_cents, s.entry_count), ', ' order by s.id)
       from ledger.settlements s where s.business_id = business),
    (select string_agg(concat_ws(' ', se.settlement_id, se.entry_id), ', ' order by se.entry_id)
       from ledger.settlement_entries se where se.business_id = business),
    (select string_agg(concat_ws(' ', j.id, j.amount_cents, j.tech_share_cents, j.business_share_cents, j.tech_id, j.closed_by), ', ' order by j.id)
       from jobs.jobs j where j.business_id = business and j.status = 'done'))
$$;
-- Everything this file can change, in one line; the business filter keeps one business only.
create function pg_temp.world(only_business uuid) returns text language sql as $$
  select concat_ws(' | ',
    (select string_agg(concat_ws(' ', m.business_id, m.user_id, m.role_id, m.active, m.deleted_at is null), ', '
                       order by m.business_id, m.user_id)
       from identity.memberships m where only_business is null or m.business_id = only_business),
    (select string_agg(concat_ws(' ', j.id, j.status, j.tech_id), ', ' order by j.id)
       from jobs.jobs j where only_business is null or j.business_id = only_business),
    (select string_agg(concat_ws(' ', o.job_id, o.tech_id, coalesce(o.answer, 'open')), ', ' order by o.job_id, o.tech_id)
       from dispatch.job_offers o where only_business is null or o.business_id = only_business),
    (select string_agg(concat_ws(' ', i.phone, i.deleted_at is null), ', ' order by i.id)
       from identity.invites i where only_business is null or i.business_id = only_business),
    (select string_agg(concat_ws(' ', e.id, e.lat, e.lng, e.accuracy_m), ', ' order by e.id)
       from jobs.job_events e where only_business is null or e.business_id = only_business),
    (select string_agg(concat_ws(' ', f.id, f.note), ', ' order by f.id)
       from ledger.fix_requests f where only_business is null or f.business_id = only_business),
    (select count(*) from jobs.picked_places p where only_business is null or p.business_id = only_business),
    (select count(*) from messaging.quiet_hours q where only_business is null or q.business_id = only_business),
    (select count(*) from audit.log l where only_business is null or l.business_id = only_business),
    case when only_business is null then
      (select string_agg(pg_temp.identity(u.id), ', ' order by u.id) from identity.users u
        where u.id::text like '%000232%')
    end,
    pg_temp.money(coalesce(only_business, pg_temp.key_pro())))
$$;
create function pg_temp.invite_open() returns boolean language sql as $$
  select exists (select 1 from identity.invites i where i.token_hash = sha256('dani-232-link')
                    and i.deleted_at is null and i.used_at is null)
$$;
-- The SQLSTATE a statement fails with, or null when it works.
create function pg_temp.fails_with_state(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return null;
exception when others then
  return sqlstate;
end
$$;
-- Rows of identity.erased_members for one person, or -1 when the table is missing.
create function pg_temp.erased_rows(person uuid) returns integer language plpgsql as $$
declare
  n integer;
begin
  if to_regclass('identity.erased_members') is null then
    return -1;
  end if;
  execute 'select count(*)::int from identity.erased_members where user_id = $1' into n using person;
  return n;
end
$$;
-- Which roles may run a function; null when the function does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;
-- Which roles may read a table; null when the table does not exist.
create function pg_temp.readers(tbl text) returns text[] language sql as $$
  select case when to_regclass(tbl) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r
               where has_table_privilege(r, to_regclass(tbl), 'SELECT')), '{}')
  end
$$;

-- Tess's identity fields, login (with password hash presence) and auth phone in one line.
create function pg_temp.tess_identity() returns text language sql as $$
  select concat_ws(' ', u.name, u.phone, u.username, u.deleted_at is null,
                   (select l.email || ' ' || (l.password_hash is not null)
                      from identity.user_logins l where l.user_id = u.id),
                   coalesce((select a.phone from auth.users a where a.id = u.id), 'no auth phone'))
    from identity.users u where u.id = pg_temp.tess()
$$;

-- Every call is kept by name, with what the database held right after it.
create temp table answers (name text primary key, answer jsonb, world text, key_pro text,
                           lock_co text, invite_open boolean, audit_count integer);
create function pg_temp.keep(name text, answer jsonb) returns void language sql as $$
  insert into answers values (name, answer, pg_temp.world(null), pg_temp.world(pg_temp.key_pro()),
    pg_temp.world(pg_temp.lock_co()), pg_temp.invite_open(), (select count(*)::int from audit.log))
$$;
create function pg_temp.kept(name text) returns answers language sql as $$
  select a from answers a where a.name = kept.name
$$;

create temp table before_erase as select
  pg_temp.event_rows(pg_temp.key_pro()) as kp_events,
  array(select e.id from jobs.job_events e where e.business_id = pg_temp.key_pro()) as kp_event_ids,
  pg_temp.points(pg_temp.dani(), pg_temp.lock_co()) as dani_lc_points,
  pg_temp.points(pg_temp.otto(), pg_temp.key_pro()) as otto_points,
  pg_temp.identity(pg_temp.dani()) as dani,
  -- Identity fields, login and auth phone only: Tess's sessions end with her last active
  -- business (B117), checked on their own.
  pg_temp.tess_identity() as tess,
  pg_temp.money(pg_temp.key_pro()) as money,
  pg_temp.reads(pg_temp.dani(), pg_temp.lock_co()) as dani_lc_reads;

select pg_temp.keep('before', null);
select pg_temp.keep('otto_on_sam', pg_temp.erase(pg_temp.otto(), pg_temp.key_pro(), pg_temp.sam()));
select pg_temp.keep('leo_in_key_pro', pg_temp.erase(pg_temp.leo(), pg_temp.key_pro(), pg_temp.sam()));
select pg_temp.keep('leo_in_lock_co', pg_temp.erase(pg_temp.leo(), pg_temp.lock_co(), pg_temp.sam()));
select pg_temp.keep('pat', pg_temp.erase(pg_temp.olivia(), pg_temp.key_pro(), pg_temp.pat()));
select pg_temp.keep('cara', pg_temp.erase(pg_temp.olivia(), pg_temp.key_pro(), pg_temp.cara()));
select pg_temp.keep('self', pg_temp.erase(pg_temp.olivia(), pg_temp.key_pro(), pg_temp.olivia()));
select pg_temp.keep('hal', pg_temp.erase(pg_temp.olivia(), pg_temp.key_pro(), pg_temp.hal()));
select pg_temp.keep('ida', pg_temp.erase(pg_temp.olivia(), pg_temp.key_pro(), pg_temp.ida()));
create temp table audit_before as select id from audit.log;
select pg_temp.keep('dani', pg_temp.erase(pg_temp.olivia(), pg_temp.key_pro(), pg_temp.dani()));
create temp table dani_audit as select l.* from audit.log l where l.id not in (select id from audit_before);
create temp table after_dani as select
  pg_temp.reads(pg_temp.dani(), pg_temp.lock_co()) as dani_lc_reads,
  -- The name readers call identity.member_name inside definers; no role runs it, so read it here.
  coalesce(to_jsonb(identity.member_name(pg_temp.key_pro(), pg_temp.dani())), 'null'::jsonb) as kp_name,
  coalesce(to_jsonb(identity.member_name(pg_temp.lock_co(), pg_temp.dani())), 'null'::jsonb) as lc_name,
  pg_temp.call(pg_temp.olivia(), format('select ledger.balances(%L)', pg_temp.key_pro())) as balances,
  pg_temp.call(pg_temp.olivia(), format('select ledger.fix_requests_page(%L, %L, null, null, 25)', pg_temp.key_pro(), 'all')) as fix_requests;
select pg_temp.keep('again', pg_temp.erase(pg_temp.olivia(), pg_temp.key_pro(), pg_temp.dani()));
select pg_temp.keep('sam', pg_temp.erase(pg_temp.olivia(), pg_temp.key_pro(), pg_temp.sam()));
select pg_temp.keep('tess', pg_temp.erase(pg_temp.olivia(), pg_temp.key_pro(), pg_temp.tess()));
select pg_temp.keep('lena', pg_temp.erase(pg_temp.olivia(), pg_temp.key_pro(), pg_temp.lena()));
select pg_temp.keep('vic', pg_temp.erase(pg_temp.olivia(), pg_temp.key_pro(), pg_temp.vic()));
select pg_temp.keep('rex', pg_temp.erase(pg_temp.olivia(), pg_temp.key_pro(), pg_temp.rex()));
create temp table erase_audit as select l.* from audit.log l where l.id not in (select id from audit_before);
create temp table after_erases as select pg_temp.money(pg_temp.key_pro()) as money;
select pg_temp.keep('settle', pg_temp.call(pg_temp.olivia(),
  format('select ledger.close_settlement(%L, %L)', pg_temp.key_pro(), pg_temp.dani())));
select pg_temp.keep('balances_after', pg_temp.call(pg_temp.olivia(),
  format('select ledger.balances(%L)', pg_temp.key_pro())));
create temp table append_only as select
  pg_temp.fails_with_state(format('update identity.erased_members set erased_at = now() where user_id = %L', pg_temp.dani())) as updating,
  pg_temp.fails_with_state(format('delete from identity.erased_members where user_id = %L', pg_temp.dani())) as deleting,
  pg_temp.erased_rows(pg_temp.dani()) as rows_left;

-- GPS points

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', pg_temp.points(pg_temp.dani(), pg_temp.key_pro())$$,
  $$values ('erased', '- - -, - - -, - - -, - - -, - - -')$$,
  'Given Dani moved Key Pro jobs to on the way and arrived with GPS points, when Olivia erases Dani, then every Key Pro event by Dani has a null lat, lng and accuracy'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome',
           (select string_agg(concat_ws(' ', e.id, e.job_id, e.from_status, e.to_status, e.user_id, e.occurred_at), ', '
                              order by e.id)
              from jobs.job_events e where e.id = any (kp_event_ids)) = kp_events,
           -- The only new event is the take back of Dani's accepted job (Membership lines).
           (select string_agg(e.job_id || ' ' || e.from_status || ' ' || e.to_status, ', ')
              from jobs.job_events e
             where e.business_id = pg_temp.key_pro() and e.id <> all (kp_event_ids))
      from before_erase$$,
  $$values ('erased', true, pg_temp.job('c1') || ' accepted new')$$,
  'Given that erase, when the events are read with the service role, then each event''s job, statuses, user and time are the same and the only new event is the accepted job going back to new'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', pg_temp.points(pg_temp.dani(), pg_temp.lock_co()) = dani_lc_points,
           dani_lc_points from before_erase$$,
  $$values ('erased', true, '29.75 -95.25 8')$$,
  'Given Dani also has points on a Lock Co job, when Olivia erases Dani in Key Pro, then the Lock Co points are unchanged'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', pg_temp.points(pg_temp.otto(), pg_temp.key_pro()) = otto_points,
           otto_points from before_erase$$,
  $$values ('erased', true, '40.5 -73.5 9')$$,
  'Given another tech''s points on the same Key Pro job, when Olivia erases Dani, then the other tech''s points are unchanged'
);

-- Personal fields

select results_eq(
  $$select (pg_temp.kept('sam')).answer ->> 'outcome', u.name, u.phone, u.username, u.deleted_at is not null,
           (select count(*)::int from identity.user_logins l where l.user_id = pg_temp.sam())
      from identity.users u where u.id = pg_temp.sam()$$,
  $$values ('erased', null::text, null::text, null::text, true, 0)$$,
  'Given Key Pro is Dani''s only business, when Olivia erases Dani, then Dani''s name, phone and username are null, her login email and password are gone and she is a removed person'
);

select results_eq(
  $$select (pg_temp.kept('sam')).answer ->> 'outcome',
           (select count(*)::int from auth.sessions where user_id = pg_temp.sam()),
           (select count(*)::int from auth.refresh_tokens where user_id = pg_temp.sam()::text),
           (select phone from auth.users where id = pg_temp.sam())$$,
  $$values ('erased', 0, 0, null::text)$$,
  'Given Key Pro is Dani''s only business, when Olivia erases Dani, then every session and refresh token of Dani is gone and her auth phone is cleared'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', pg_temp.identity(pg_temp.dani()) = b.dani,
           a.dani_lc_reads = b.dani_lc_reads, b.dani_lc_reads like '1 %'
      from before_erase b, after_dani a$$,
  $$values ('erased', true, true, true)$$,
  'Given Dani is also active in Lock Co, when Olivia erases Dani in Key Pro, then Dani''s name, phone, username, login and sessions are unchanged and she still reads Lock Co''s rows'
);

select results_eq(
  $$select (pg_temp.kept('tess')).answer ->> 'outcome', pg_temp.tess_identity() = tess,
           tess like '% +15552320013',
           (select count(*)::int from auth.sessions where user_id = pg_temp.tess()),
           (select count(*)::int from auth.refresh_tokens where user_id = pg_temp.tess()::text)
      from before_erase$$,
  $$values ('erased', true, true, 0, 0)$$,
  'Given Dani is turned off (not removed) in Lock Co, when Olivia erases Dani in Key Pro, then Dani''s identity fields, login and auth phone are unchanged and her sessions end (B117)'
);

select results_eq(
  $$select (pg_temp.kept('lena')).answer ->> 'outcome', u.name, u.phone, u.username, u.deleted_at is not null,
           (select count(*)::int from identity.user_logins l where l.user_id = pg_temp.lena()),
           (select count(*)::int from auth.sessions where user_id = pg_temp.lena())
      from identity.users u where u.id = pg_temp.lena()$$,
  $$values ('erased', null::text, null::text, null::text, true, 0, 0)$$,
  'Given Dani left Lock Co earlier, when Olivia erases Dani in Key Pro, then her identity fields are erased as for her only business'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome',
           (select note from ledger.fix_requests where business_id = pg_temp.key_pro() and tech_id = pg_temp.dani()),
           (select note from ledger.fix_requests where business_id = pg_temp.lock_co() and tech_id = pg_temp.dani()),
           (select count(*)::int from jobs.picked_places where business_id = pg_temp.key_pro() and user_id = pg_temp.dani()),
           (select count(*)::int from jobs.picked_places where business_id = pg_temp.lock_co() and user_id = pg_temp.dani()),
           (select count(*)::int from messaging.quiet_hours where business_id = pg_temp.key_pro() and user_id = pg_temp.dani()),
           (select count(*)::int from messaging.quiet_hours where business_id = pg_temp.lock_co() and user_id = pg_temp.dani())$$,
  $$values ('erased', null::text, 'Dani LC note', 0, 1, 0, 1)$$,
  'Given Dani has a fix request note, picked places and quiet hours in Key Pro and in Lock Co, when Olivia erases Dani in Key Pro, then the Key Pro note is null and the Key Pro picks and quiet hours are gone, and the Lock Co ones are unchanged'
);

-- Membership, jobs and offers

select results_eq(
  $$select a.answer ->> 'outcome', a.answer -> 'member' ->> 'business_id', a.answer -> 'member' ->> 'user_id',
           a.answer -> 'member' ->> 'erased_at' is not null,
           (select m.active::text || ' ' || (m.deleted_at is not null)::text from identity.memberships m
             where m.id = pg_temp.dani_kp())
      from pg_temp.kept('dani') a$$,
  $$values ('erased', pg_temp.key_pro()::text, pg_temp.dani()::text, true, 'false true')$$,
  'Given Dani is active in Key Pro, when Olivia erases her, then the answer is erased and her Key Pro membership is not active and removed'
);

select results_eq(
  $$values ((pg_temp.kept('before')).invite_open, (pg_temp.kept('dani')).answer ->> 'outcome', (pg_temp.kept('dani')).invite_open)$$,
  $$values (true, 'erased', false)$$,
  'Given an open invite for Dani''s phone in Key Pro, when Olivia erases Dani, then the invite stops working'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', pg_temp.state('c1'),
           (select answer from dispatch.job_offers where job_id = pg_temp.job('c7') and tech_id = pg_temp.dani())$$,
  $$values ('erased', 'new no tech', 'taken')$$,
  'Given Dani holds an accepted job and a waiting offer in Key Pro, when Olivia erases her, then the job is new with no tech and the offer reads taken'
);

select results_eq(
  $$select (pg_temp.kept('hal')).answer, (pg_temp.kept('ida')).answer,
           (pg_temp.kept('ida')).world = (pg_temp.kept('self')).world$$,
  $$values ('{"outcome": "member_has_started_job"}'::jsonb, '{"outcome": "member_has_started_job"}'::jsonb, true)$$,
  'Given Dani holds an on the way or arrived job in Key Pro, when Olivia erases her, then the answer is member_has_started_job and nothing changes'
);

select results_eq(
  $$select (pg_temp.kept('vic')).answer ->> 'outcome', (pg_temp.kept('rex')).answer ->> 'outcome',
           pg_temp.points(pg_temp.vic(), pg_temp.key_pro()), pg_temp.points(pg_temp.rex(), pg_temp.key_pro()),
           (select string_agg(coalesce(u.name, '-') || ' ' || coalesce(u.username, '-'), ', ' order by u.id)
              from identity.users u where u.id in (pg_temp.vic(), pg_temp.rex()))$$,
  $$values ('erased', 'erased', '- - -', '- - -', '- -, - -')$$,
  'Given Dani already left Key Pro or was turned off, when Olivia erases her, then the answer is erased and her points and fields are erased'
);

-- Money stays, "Removed person"

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', (pg_temp.kept('rex')).answer ->> 'outcome',
           a.money = b.money from before_erase b, after_erases a$$,
  $$values ('erased', 'erased', true)$$,
  'Given Dani has done jobs, ledger lines and a settlement in Key Pro, when Olivia erases her, then every ledger line, settlement, job amount and job tech id is the same as before'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', b ->> 'tech_name', (b ->> 'balance_cents')::bigint
      from after_dani, jsonb_array_elements(after_dani.balances) b
     where b ->> 'tech_id' = pg_temp.dani()::text$$,
  $$values ('erased', null::text, 1700::bigint)$$,
  'Given Dani has unsettled lines, when Olivia erases her, then the owner''s balances list Dani''s tech id with the same cents and no name'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', s.answer ->> 'outcome',
           s.answer -> 'settlement' ->> 'amount_cents', s.answer -> 'settlement' ->> 'entry_count',
           (select b ->> 'balance_cents' from jsonb_array_elements((pg_temp.kept('balances_after')).answer) b
             where b ->> 'tech_id' = pg_temp.dani()::text)
      from pg_temp.kept('settle') s$$,
  $$values ('erased', 'closed', '1700', '2', '0')$$,
  'Given Dani is erased in Key Pro, when the owner closes Dani''s week, then the settlement takes all her lines and her balance reads zero'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', kp_name, lc_name from after_dani$$,
  $$values ('erased', 'null'::jsonb, '"Dani"'::jsonb)$$,
  'Given Dani is also active in Lock Co, when Olivia erases her in Key Pro, then Key Pro''s member name for Dani is null and Lock Co''s is still her name'
);

select results_eq(
  $$select (pg_temp.kept('dani')).answer ->> 'outcome', f ? 'tech_name', f ->> 'tech_name'
      from after_dani, jsonb_array_elements(after_dani.fix_requests -> 'fix_requests') f
     where f ->> 'tech_id' = pg_temp.dani()::text$$,
  $$values ('erased', true, null::text)$$,
  'Given Dani is also active in Lock Co and has a fix request in Key Pro, when the owner reads Key Pro''s fix requests, then Dani''s request shows no tech name'
);

-- Audit log (ADR 0011)

select results_eq(
  $$select l.actor_user_id, l.table_name, l.row_id, l.before, l.after
      from audit.log l where l.business_id = pg_temp.key_pro() and l.action = 'team.erase' and l.row_id = pg_temp.dani()$$,
  $$values (pg_temp.olivia(), 'identity.erased_members', pg_temp.dani(), null::jsonb, null::jsonb)$$,
  'Given an erase, when Key Pro''s audit log is read, then it has one team.erase row by Olivia naming Dani, and its before and after hold no value'
);

select results_eq(
  $$select (select count(*)::int > 0 from dani_audit),
           -- Clock times go first: a timestamp at 05:38:42.58 matched '42\.5' and failed CI.
           (select count(*)::int from erase_audit l
             where regexp_replace(concat(l.before::text, ' ', l.after::text),
                     '[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?', '', 'g') ~* any (array[
               '41\.12', '73\.65', '42\.5', '43\.5', '40\.66', 'fake-232',
               'Dani', 'Sam', 'Tess', 'Lena', 'Vic"', 'Rex',
               '555232', '\.k"', 'b232@example', 'argon2', 'secret note']))$$,
  $$values (true, 0)$$,
  'Given an erase, when every audit row the erase wrote is read, then none holds a GPS point, name, phone, username, email or note value'
);

select results_eq(
  $$select (pg_temp.kept('sam')).answer ->> 'outcome', l.business_id, l.changed_columns @> array['deleted_at']
      from audit.log l
     where l.table_name = 'identity.users' and l.row_id = pg_temp.sam() and 'deleted_at' = any (l.changed_columns)$$,
  $$values ('erased', pg_temp.key_pro(), true)$$,
  'Given Key Pro is Dani''s only business, when Olivia erases her, then Key Pro''s audit log has the identity.users row naming the deleted_at change'
);

-- Retry and refusals

select results_eq(
  $$select (pg_temp.kept('again')).answer ->> 'outcome',
           (pg_temp.kept('again')).answer -> 'member' ->> 'erased_at' = (pg_temp.kept('dani')).answer -> 'member' ->> 'erased_at',
           (pg_temp.kept('again')).world = (pg_temp.kept('dani')).world,
           (pg_temp.kept('again')).audit_count = (pg_temp.kept('dani')).audit_count$$,
  $$values ('erased', true, true, true)$$,
  'Given Dani is erased in Key Pro, when Olivia erases her again, then the answer is erased with the first erased time and no row or audit row is written'
);

select results_eq(
  $$select (pg_temp.kept('pat')).answer, (pg_temp.kept('pat')).world = (pg_temp.kept('leo_in_lock_co')).world$$,
  $$values ('{"outcome": "not_found"}'::jsonb, true)$$,
  'Given a person who was never in Key Pro, when Olivia erases them, then the answer is not_found and nothing changes'
);

select results_eq(
  $$select (pg_temp.kept('cara')).answer, (pg_temp.kept('cara')).world = (pg_temp.kept('pat')).world$$,
  $$values ('{"outcome": "protected_member"}'::jsonb, true)$$,
  'Given a co-owner who can manage Key Pro, when Olivia erases them, then the answer is protected_member and nothing changes'
);

select results_eq(
  $$select (pg_temp.kept('self')).answer, (pg_temp.kept('self')).world = (pg_temp.kept('cara')).world$$,
  $$values ('{"outcome": "protected_member"}'::jsonb, true)$$,
  'Given Olivia, when she erases herself, then the answer is protected_member and nothing changes'
);

select results_eq(
  $$select updating is not null and updating <> '42P01', deleting is not null and deleting <> '42P01', rows_left
      from append_only$$,
  $$values (true, true, 1)$$,
  'Given the erased members list, when anyone updates or deletes a row, then the database refuses'
);

-- Permissions

select results_eq(
  $$select (select count(*)::int from identity.permissions where key = 'team.erase'),
           (select count(*)::int from identity.roles r
             where r.key = 'owner' and r.deleted_at is null
               and not exists (select 1 from identity.role_permissions rp
                                where rp.role_id = r.id and rp.permission_key = 'team.erase'))$$,
  $$values (1, 0)$$,
  'Given the permission catalog, when the keys are compared, then `identity.permissions` has `team.erase` (`permissionKeys` in `@jovi/shared` is checked by `permission-keys.test.ts`), and every live owner role holds it'
);

select results_eq(
  $$select (pg_temp.kept('otto_on_sam')).answer, (pg_temp.kept('otto_on_sam')).world = (pg_temp.kept('before')).world$$,
  $$values ('{"error": "42501"}'::jsonb, true)$$,
  'Given a tech of Key Pro, when they call identity.erase_member for another tech, then it is refused and nothing changes'
);

select results_eq(
  $$select (pg_temp.kept('leo_in_key_pro')).answer in ('{"error": "42501"}'::jsonb, '{"outcome": "not_found"}'::jsonb),
           (pg_temp.kept('leo_in_lock_co')).answer in ('{"error": "42501"}'::jsonb, '{"outcome": "not_found"}'::jsonb),
           (pg_temp.kept('leo_in_lock_co')).key_pro = (pg_temp.kept('otto_on_sam')).key_pro$$,
  $$values (true, true, true)$$,
  'Given the owner of Lock Co, when they erase a person of Key Pro who is not in Lock Co, then it is refused or not_found and nothing in Key Pro changes'
);

select results_eq(
  $$select pg_temp.runners('identity.erase_member(uuid,uuid)'), pg_temp.runners('jobs.erase_member_points(uuid,uuid)')$$,
  $$values (array['jovi_api'], '{}'::text[])$$,
  'Given a signed in person or the service role, when they call identity.erase_member or jobs.erase_member_points directly, then they may not; only the API role runs identity.erase_member'
);

select results_eq(
  $$select pg_temp.readers('identity.erased_members')$$,
  $$values ('{}'::text[])$$,
  'Given the API role, the service role or a signed in person, when they read identity.erased_members, then they may not'
);

select * from finish();
rollback;
