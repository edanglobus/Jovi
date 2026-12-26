-- B08 acceptance: tech invites. Spec: agent-os/specs/2026-12-13-2005-tech-invites
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- Fixtures, written as the database owner. Olive owns Key Pro (default 40%), Ann is its tech,
-- Bob owns Bob Locks. Tia and Ted are new to Jovi, Rex was in Key Pro and was removed, Nia has
-- no verified phone. B38: everyone who joins has signed up first (an identity user); Tia gave no
-- contact phone, and whoever holds a live link joins, with no phone match (B130 choice 1).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000008a0', '+15550000810', now()),
  ('00000000-0000-0000-0000-0000000008a1', '+15550000811', now()),
  ('00000000-0000-0000-0000-0000000008b0', '+15550000820', now()),
  ('00000000-0000-0000-0000-0000000008c1', '15550000831', now()),
  ('00000000-0000-0000-0000-0000000008c2', '+15550000832', now()),
  ('00000000-0000-0000-0000-0000000008c3', '+15550000833', now()),
  ('00000000-0000-0000-0000-0000000008c4', '+15550000834', null);
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000008a0', '+15550000810', 'Olive'),
  ('00000000-0000-0000-0000-0000000008a1', '+15550000811', 'Ann'),
  ('00000000-0000-0000-0000-0000000008b0', '+15550000820', 'Bob'),
  ('00000000-0000-0000-0000-0000000008c3', '+15550000833', 'Rex'),
  ('00000000-0000-0000-0000-0000000008c1', null, 'Tia'),
  ('00000000-0000-0000-0000-0000000008c2', '+15550000832', 'Ted'),
  ('00000000-0000-0000-0000-0000000008c4', null, 'Nia');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000080a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000080b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000008ad', '00000000-0000-0000-0000-00000000080a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000008ae', '00000000-0000-0000-0000-00000000080a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000008bd', '00000000-0000-0000-0000-00000000080b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000080a'::uuid, '00000000-0000-0000-0000-0000000008ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000080b', '00000000-0000-0000-0000-0000000008bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000080a', '00000000-0000-0000-0000-0000000008ae', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent, deleted_at) values
  ('00000000-0000-0000-0000-00000000080a', '00000000-0000-0000-0000-0000000008a0', '00000000-0000-0000-0000-0000000008ad', null, null),
  ('00000000-0000-0000-0000-00000000080a', '00000000-0000-0000-0000-0000000008a1', '00000000-0000-0000-0000-0000000008ae', 35, null),
  ('00000000-0000-0000-0000-00000000080a', '00000000-0000-0000-0000-0000000008c3', '00000000-0000-0000-0000-0000000008ae', 30, now()),
  ('00000000-0000-0000-0000-00000000080b', '00000000-0000-0000-0000-0000000008b0', '00000000-0000-0000-0000-0000000008bd', null, null);

-- pgTAP lives in extensions; Supabase grants that to its own roles, the test grants it here.
grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.hash(token text) returns bytea language sql as $$
  select sha256(convert_to(token, 'UTF8'))
$$;
grant execute on function pg_temp.hash(text) to jovi_api;

-- Inviting

select pg_temp.as_caller('00000000-0000-0000-0000-0000000008a0');
create temp table tia_invite as select identity.create_invite(
  '00000000-0000-0000-0000-00000000080a', null, '+15550000831', null, 'Tia', 45::smallint, pg_temp.hash('tia-1')) as answer;
create temp table ted_invite as select identity.create_invite(
  '00000000-0000-0000-0000-00000000080a', null, '+15550000832', null, 'Ted', null, pg_temp.hash('ted-1')) as answer;
reset role;

select results_eq(
  $$select i.phone, i.name, i.tech_percent::int, i.token_hash = pg_temp.hash('tia-1'),
           i.expires_at = i.created_at + interval '7 days', (t.answer ->> 'outcome'),
           position('tia-1' in t.answer::text) = 0
      from identity.invites i, tia_invite t where i.id = (t.answer -> 'invite' ->> 'id')::uuid$$,
  $$values ('+15550000831', 'Tia', 45, true, true, 'created', true)$$,
  'Given an owner, when they invite a phone, then an invite is saved for 7 days with the phone, name, tech percent and a hash of the token, never the token'
);

select is(
  (select tech_percent::int from identity.invites where token_hash = pg_temp.hash('ted-1')),
  40,
  'Given no tech percent, when an owner invites a phone, then the invite takes the business default tech percent'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000008a0');
select identity.create_invite('00000000-0000-0000-0000-00000000080a', null, '+15550000832', null, 'Ted', 50::smallint, pg_temp.hash('ted-2'));
reset role;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008c2');
create temp table ted_old as select identity.join_invite(pg_temp.hash('ted-1')) as answer;
reset role;
select results_eq(
  $$select (select count(*)::int from identity.invites
             where phone = '+15550000832' and deleted_at is null and used_at is null),
           (select answer ->> 'outcome' from ted_old)$$,
  $$values (1, 'expired')$$,
  'Given an open invite for a phone, when the owner invites the same phone again, then the old invite stops working and only the new one is open'
);

create temp table invites_before as select count(*) n from identity.invites;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008a0');
create temp table ann_invite as select identity.create_invite(
  '00000000-0000-0000-0000-00000000080a', null, '+15550000811', null, 'Ann', null, pg_temp.hash('ann-1')) as answer;
reset role;
select results_eq(
  $$select answer ->> 'outcome', (select count(*) from identity.invites) - (select n from invites_before)
      from ann_invite$$,
  $$values ('already_member', 0::bigint)$$,
  'Given a phone that is already an active member, when the owner invites it, then the answer is already member and nothing is saved'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000008a1');
select throws_ok(
  $$select identity.create_invite('00000000-0000-0000-0000-00000000080a', null, '+15550000899', null, 'Zed', null, pg_temp.hash('z-1'))$$,
  '42501', null,
  'Given a tech of the business, when they invite a phone, then the database rejects it'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000008b0');
select throws_ok(
  $$select identity.create_invite('00000000-0000-0000-0000-00000000080a', null, '+15550000899', null, 'Zed', null, pg_temp.hash('z-2'))$$,
  '42501', null,
  'Given an owner of another business, when they invite a phone into this one, then the database rejects it'
);
reset role;

-- Joining

select pg_temp.as_caller('00000000-0000-0000-0000-0000000008c1');
create temp table tia_joined as select identity.join_invite(pg_temp.hash('tia-1')) as answer;
reset role;

select results_eq(
  $$select r.key, m.active, m.tech_percent::int, (i.used_by = m.user_id and i.used_at is not null),
           (j.answer ->> 'outcome'), (j.answer -> 'business' ->> 'name')
      from identity.memberships m join identity.roles r on r.id = m.role_id
      join identity.invites i on i.token_hash = pg_temp.hash('tia-1'), tia_joined j
     where m.business_id = '00000000-0000-0000-0000-00000000080a'
       and m.user_id = '00000000-0000-0000-0000-0000000008c1' and m.deleted_at is null$$,
  $$values ('technician', true, 45, true, 'joined', 'Key Pro')$$,
  'Given a live invite, when a signed-up person joins with its token, then they are an active technician of the business with the invite''s percent and the invite is used'
);

select results_eq(
  $$select phone, name from identity.users where id = '00000000-0000-0000-0000-0000000008c1'$$,
  $$values (null::text, 'Tia')$$,
  'Given a person with no contact phone, when they join, then they still have none, never the invite''s, and their name stays'
);

create temp table memberships_before as select count(*) n from identity.memberships;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008c1');
create temp table tia_again as select identity.join_invite(pg_temp.hash('tia-1')) as answer;
reset role;
select results_eq(
  $$select answer ->> 'outcome', answer -> 'business' ->> 'id',
           (select count(*) from identity.memberships) - (select n from memberships_before)
      from tia_again$$,
  $$values ('joined', '00000000-0000-0000-0000-00000000080a', 0::bigint)$$,
  'Given an invite the caller already used, when they join with it again, then the answer is the same business and nothing changes'
);

-- Tia is disabled; her old link no longer tells her about the business.
update identity.memberships set active = false
 where user_id = '00000000-0000-0000-0000-0000000008c1';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008c1');
select is(identity.join_invite(pg_temp.hash('tia-1')) ->> 'outcome', 'not_found',
  'Given a person who used an invite and was disabled since, when they join with it again, then the answer is not found');
reset role;
update identity.memberships set active = true
 where user_id = '00000000-0000-0000-0000-0000000008c1';

-- Bob takes Tia's used token.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008b0');
create temp table bob_used as select identity.join_invite(pg_temp.hash('tia-1')) as answer;
reset role;
select results_eq(
  $$select answer ->> 'outcome', answer ? 'business',
           (select count(*)::int from identity.memberships
             where user_id = '00000000-0000-0000-0000-0000000008b0'),
           (select used_by = '00000000-0000-0000-0000-0000000008c1' from identity.invites
             where token_hash = pg_temp.hash('tia-1'))
      from bob_used$$,
  $$values ('expired', false, 1, true)$$,
  'Given an invite used by someone else, when another person joins with it, then the answer is expired and nothing is saved'
);

-- Rex was removed; Olive invites him back, and the invite is 8 days old.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008a0');
select identity.create_invite('00000000-0000-0000-0000-00000000080a', null, '+15550000833', null, 'Rex', null, pg_temp.hash('rex-1'));
reset role;
update identity.invites set created_at = now() - interval '8 days', expires_at = now() - interval '1 day'
 where token_hash = pg_temp.hash('rex-1');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008c3');
create temp table rex_old as select identity.join_invite(pg_temp.hash('rex-1')) as answer;
reset role;
select results_eq(
  $$select answer ->> 'outcome', answer ? 'business',
           (select count(*)::int from identity.memberships
             where user_id = '00000000-0000-0000-0000-0000000008c3' and deleted_at is null)
      from rex_old$$,
  $$values ('expired', false, 0)$$,
  'Given an invite older than 7 days, when the invited person joins, then the answer is expired and no membership is added'
);

-- Olive invites Bob's number; Ted joins with that token (B38: no phone match).
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008a0');
select identity.create_invite('00000000-0000-0000-0000-00000000080a', null, '+15550000820', null, 'Bob', null, pg_temp.hash('bob-1'));
reset role;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008c2');
create temp table ted_wrong as select identity.join_invite(pg_temp.hash('bob-1')) as answer;
reset role;
select results_eq(
  $$select answer ->> 'outcome', answer ? 'business',
           (select count(*)::int from identity.memberships
             where user_id = '00000000-0000-0000-0000-0000000008c2'),
           (select used_at is null from identity.invites where token_hash = pg_temp.hash('bob-1'))
      from ted_wrong$$,
  $$values ('joined', true, 1, false)$$,
  'Given an invite for phone A, when a person with verified phone B joins with its token, then they join (no phone match, B38)'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000008c2');
select is(identity.join_invite(pg_temp.hash('no-such-token')) ->> 'outcome', 'not_found',
  'Given a token that matches no invite, when someone joins with it, then the answer is not found');
reset role;

-- Nia has no verified phone; Olive invites her number.
update auth.users set phone = '+15550000834' where id = '00000000-0000-0000-0000-0000000008c4';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008a0');
select identity.create_invite('00000000-0000-0000-0000-00000000080a', null, '+15550000834', null, 'Nia', null, pg_temp.hash('nia-1'));
reset role;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008c4');
create temp table nia_join as select identity.join_invite(pg_temp.hash('nia-1')) as answer;
reset role;
select results_eq(
  $$select answer ->> 'outcome',
           exists (select 1 from identity.users where id = '00000000-0000-0000-0000-0000000008c4'),
           exists (select 1 from identity.memberships where user_id = '00000000-0000-0000-0000-0000000008c4')
      from nia_join$$,
  $$values ('joined', true, true)$$,
  'Given a person without a verified phone, when they join, then they join (no phone match, B38)'
);

-- Dee was an owner of Key Pro and is disabled; Olive invites her back as a tech.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000008c5', '+15550000835', now()),
  ('00000000-0000-0000-0000-0000000008c6', '+15550000836', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000008c5', '+15550000835', 'Dee'),
  ('00000000-0000-0000-0000-0000000008c6', '+15550000836', 'Ray');
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000080a', '00000000-0000-0000-0000-0000000008c5', '00000000-0000-0000-0000-0000000008ad', false);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008a0');
select identity.create_invite('00000000-0000-0000-0000-00000000080a', null, '+15550000835', null, 'Dee', 30::smallint, pg_temp.hash('dee-1'));
select identity.create_invite('00000000-0000-0000-0000-00000000080a', null, '+15550000836', null, 'Ray', null, pg_temp.hash('ray-1'));
reset role;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008c5');
select identity.join_invite(pg_temp.hash('dee-1'));
reset role;
select results_eq(
  $$select r.key, m.active, m.tech_percent::int, (select count(*)::int from identity.memberships
              where user_id = '00000000-0000-0000-0000-0000000008c5')
      from identity.memberships m join identity.roles r on r.id = m.role_id
     where m.user_id = '00000000-0000-0000-0000-0000000008c5'$$,
  $$values ('technician', true, 30, 1)$$,
  'Given a disabled owner of the business, when they join with a technician invite, then they are active again as a technician with the invite''s percent'
);

-- Ray is removed after the invite; his auth phone is set again to show removal alone blocks.
update identity.users set deleted_at = now() where id = '00000000-0000-0000-0000-0000000008c6';
update auth.users set phone = '+15550000836', phone_confirmed_at = now()
 where id = '00000000-0000-0000-0000-0000000008c6';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008c6');
create temp table ray_join as select identity.join_invite(pg_temp.hash('ray-1')) as answer;
reset role;
select results_eq(
  $$select answer ->> 'outcome',
           exists (select 1 from identity.memberships where user_id = '00000000-0000-0000-0000-0000000008c6'),
           (select used_at is null from identity.invites where token_hash = pg_temp.hash('ray-1'))
      from ray_join$$,
  $$values ('not_found', false, true)$$,
  'Given a removed person, when they join with an invite for their phone, then the answer is not found and nothing is saved'
);

-- Bob invites Ted, then Bob Locks is removed.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008b0');
select identity.create_invite('00000000-0000-0000-0000-00000000080b', null, '+15550000832', null, 'Ted', null, pg_temp.hash('ted-b'));
reset role;
update identity.businesses set deleted_at = now() where id = '00000000-0000-0000-0000-00000000080b';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000008c2');
select is(identity.join_invite(pg_temp.hash('ted-b')) ->> 'outcome', 'not_found',
  'Given a removed business, when its invited person joins, then the answer is not found');
reset role;

-- Ted, signed in with no invite, tries to add himself as the app would.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008c2","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$insert into identity.memberships (business_id, user_id, role_id)
    values ('00000000-0000-0000-0000-00000000080a', '00000000-0000-0000-0000-0000000008c2',
            '00000000-0000-0000-0000-0000000008ae')$$,
  '42501', null,
  'Given a signed-in person with no invite, when they add their own membership to a business, then the database rejects it'
);
select throws_ok(
  'select count(*) from identity.invites', '42501', null,
  'Given invites, when signed-in users read the table, then they can''t (only the API reads it)'
);
reset role;

select is(
  (select coalesce(array_agg(format('%s %s', f, r) order by 1), '{}')
     from unnest(array['identity.create_invite(uuid,text,text,text,text,smallint,bytea)',
                       'identity.join_invite(bytea)', 'identity.join_invite(bytea,text)']) f
    cross join (values ('anon'), ('authenticated'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, f::regprocedure, 'EXECUTE') <> (r = 'jovi_api')),
  '{}'::text[],
  'Given the invite functions, when their grants are checked, then only the API role can run them'
);

select results_eq(
  $$select l.actor_user_id, l.after ->> 'phone', l.after ->> 'name', l.after ->> 'token_hash',
           l.after ->> 'tech_percent'
      from audit.log l join identity.invites i on i.id = l.row_id
     where l.table_name = 'identity.invites' and l.action = 'identity.invites.insert'
       and i.token_hash = pg_temp.hash('tia-1')$$,
  $$values ('00000000-0000-0000-0000-0000000008a0'::uuid, 'changed', 'changed', 'changed', '45')$$,
  'Given an owner who invites a phone, when the audit log is read, then the invite row names them and keeps no phone, name or token hash value'
);

select * from finish();
rollback;
