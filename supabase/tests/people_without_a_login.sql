-- B652: a row in identity.users may have no login, and nothing changes for the people of today.
-- Spec: agent-os/specs/2026-12-25-2200-job-by-link/b652.md ("What could break for members").
-- The rows of before the migration: outside-techs.repo.db.test.ts, which runs it on saved members.
-- The outside techs here are made with identity.outside_tech_to_send. Until it exists they get a
-- made-up id, so each line fails by itself.
-- B714: the key that keeps them out of identity.memberships (agent-os/specs/2026-12-26-1130-outside-techs-erased).
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b652 people ' || name)::uuid $$;

-- Business a: Olive (owner), Ann (35%), Ned (no percent of his own), Mute (his notices are off).
-- Business b: Bob (owner). Rae logged in once and was removed. Default percent: a 40, b 30.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(p), '+1555652' || n, now()
    from (values ('olive', '0001'), ('ann', '0002'), ('ned', '0003'), ('mute', '0004'), ('bob', '0005'),
                 ('rae', '0006')) x(p, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(p), '+1555652' || n, initcap(p)
    from (values ('olive', '0001'), ('ann', '0002'), ('ned', '0003'), ('mute', '0004'), ('bob', '0005'),
                 ('rae', '0006')) x(p, n);
update identity.users set deleted_at = now() where id = pg_temp.id('rae');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('a'), 'Key Pro', 'America/New_York', 40), (pg_temp.id('b'), 'Lock Co', 'America/New_York', 30);
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id(b || 'owner'), pg_temp.id(b), 'owner', 'Owner' from unnest(array['a', 'b']) b
  union all select pg_temp.id('tech'), pg_temp.id('a'), 'technician', 'Tech';
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(b || 'owner'), key from identity.permissions, unnest(array['a', 'b']) b
  union all select pg_temp.id('a'), pg_temp.id('tech'), 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent)
  select pg_temp.id(b), pg_temp.id(p), pg_temp.id(r), percent::smallint
    from (values ('a', 'olive', 'aowner', null), ('a', 'ann', 'tech', 35), ('a', 'ned', 'tech', null),
                 ('a', 'mute', 'tech', 35), ('b', 'bob', 'bowner', null)) x(b, p, r, percent);
insert into messaging.settings (business_id, user_id, category, enabled) values
  (pg_temp.id('a'), pg_temp.id('mute'), 'job_changed', false);

-- "SQLSTATE rule" a statement fails with, "worked" when it doesn't fail. Rolls itself back.
create function pg_temp.result_of(statement text) returns text language plpgsql as $$
declare
  rule text;
begin
  begin
    execute statement;
    raise exception 'worked' using errcode = 'P0652';
  exception
    when sqlstate 'P0652' then return 'worked';
    when others then
      get stacked diagnostics rule = constraint_name;
      return btrim(sqlstate || ' ' || rule);
  end;
end
$$;

-- An outside tech, saved with the door. Answers their id.
create function pg_temp.save(business text, name text, phone text, percent integer default null)
returns uuid language plpgsql as $$
declare
  answer jsonb;
begin
  execute 'select identity.outside_tech_to_send($1, null, $2, $3, $4::smallint)'
    into answer using pg_temp.id(business), name, phone, percent;
  return (answer ->> 'tech_id')::uuid;
exception when undefined_function then
  return pg_temp.id(name);
end
$$;

-- A statement's one value as text, or the SQLSTATE it fails with.
create function pg_temp.value_of(statement text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute statement into answer;
  return answer;
exception when others then
  return sqlstate;
end
$$;
-- If a notice is saved for one person of business a: true or false.
create function pg_temp.noticed(person uuid, category text) returns text language sql as $$
  select pg_temp.value_of(format('select (messaging.record(%L, %L, %L, null)).id is not null',
                                 pg_temp.id('a'), person, category))
$$;

-- Asked before anyone is saved as an outside tech.
create temp table removed_before as
  select identity.phone_is_removed('+15556520006') as rae, identity.phone_is_removed('+15556520002') as ann;
create temp table saved as
  select pg_temp.save('a', 'Otis', '+15556529001', 45) as otis,
         pg_temp.save('b', 'Bea', '+15556529002', 25) as bea,
         pg_temp.save('b', 'Rae Again', '+15556520006') as rae_again,
         pg_temp.save('b', 'Ann Elsewhere', '+15556520002') as ann_elsewhere;

select is(
  pg_temp.result_of(format('insert into identity.users (id, name) values (%L, %L)', pg_temp.id('ghost'), 'Ghost')),
  '23503 users_login_id_fkey',
  'Given a real account, when its row is saved with no login behind it, then it is refused by the new key'
);

select results_eq(
  $$select pg_temp.result_of(format('delete from auth.users where id = %L', pg_temp.id('ann'))),
           (select confdeltype::text from pg_constraint
             where conname = 'users_login_id_fkey' and confrelid = 'auth.users'::regclass)$$,
  $$values ('23503 users_login_id_fkey', 'r')$$,
  'Given a person with jobs and money, when their login is deleted in Supabase, then it is refused (on delete restrict)'
);

select results_eq(
  $$select count(*)::int, bool_and((to_jsonb(u) ->> 'has_login')::boolean),
           bool_and((to_jsonb(u) ->> 'login_id')::uuid = u.id)
      from identity.users u
     where u.id in (select pg_temp.id(p) from unnest(array['olive', 'ann', 'ned', 'mute', 'bob', 'rae']) p)$$,
  $$values (6, true, true)$$,
  'Given people who log in, when their rows are read, then has_login is true and login_id is their id'
);

select results_eq(
  $$select (select array_agg((conname || ' ' || convalidated) collate "default" order by conname) from pg_constraint
             where conrelid = 'identity.users'::regclass
               and conname in ('users_id_fkey', 'users_login_id_fkey', 'users_no_login_empty')),
           (select coalesce(array_agg(k order by k), '{}') from (values
    ('analytics.exports.exports_requested_by_fkey'), ('analytics.get_started.get_started_hidden_by_fkey'),
    ('analytics.monthly_goals.monthly_goals_user_id_fkey'),
    ('dispatch.availability.availability_tech_id_fkey'), ('dispatch.hand_backs.hand_backs_tech_id_fkey'),
    ('dispatch.job_offers.job_offers_sent_by_fkey'), ('dispatch.job_offers.job_offers_tech_id_fkey'),
    ('documents.invoices.invoices_created_by_fkey'), ('documents.invoices.invoices_paid_by_fkey'),
    ('documents.invoices.invoices_paid_undone_by_user'), ('files.attachments.attachments_uploaded_by_fkey'),
    ('files.business_logos.business_logos_uploaded_by_fkey'), ('identity.invites.invites_invited_by_fkey'),
    ('identity.invites.invites_used_by_fkey'), ('identity.member_notes.member_notes_user_id_fkey'),
    ('identity.memberships.memberships_user_id_fkey'), ('identity.time_off.time_off_created_by_fkey'),
    ('identity.time_off.time_off_user_id_fkey'), ('jobs.estimates.estimates_created_by_fkey'),
    ('jobs.estimates.estimates_decided_by_user'), ('jobs.job_events.job_events_user_id_fkey'),
    ('jobs.jobs.jobs_closed_by_fkey'), ('jobs.jobs.jobs_created_by_fkey'), ('jobs.jobs.jobs_tech_id_fkey'),
    ('jobs.picked_places.picked_places_user'), ('jobs.saved_filters.saved_filters_user_id_fkey'),
    ('jobs.tech_adds.tech_adds_added_by_fkey'), ('ledger.entries.entries_created_by_fkey'),
    ('ledger.entries.entries_tech_id_fkey'), ('ledger.fix_requests.fix_requests_tech_id_fkey'),
    ('ledger.settlements.settlements_closed_by_fkey'), ('ledger.settlements.settlements_tech_id_fkey'),
    ('messaging.notifications.notifications_user_id_fkey'), ('messaging.push_tokens.push_tokens_user_id_fkey'),
    ('messaging.quiet_hours.quiet_hours_user_id_fkey'), ('messaging.settings.settings_user_id_fkey'),
    ('platform.idempotency_keys.idempotency_keys_user_id_fkey'), ('platform.queue.queue_requested_by_fkey'),
    ('support.feedback.feedback_user_id_fkey')
           ) kept(k)
             where k not in (select conrelid::regclass || '.' || conname from pg_constraint
                              where contype = 'f' and confrelid = 'identity.users'::regclass
                                and confkey = (select array_agg(attnum) from pg_attribute
                                                where attrelid = 'identity.users'::regclass and attname = 'id')))$$,
  $$values (array['users_login_id_fkey true', 'users_no_login_empty true'], '{}'::text[])$$,
  'Given the keys, when they are read, then both new rules are validated, the old key is gone and every key to a person''s id is still there'
);

select results_eq(
  $$select pg_temp.result_of(format('update identity.users set has_login = false, name = null, phone = null where id = %L', pg_temp.id('ann'))),
           pg_temp.result_of(format('update identity.users set has_login = true where id = %L', (select otis from saved)))$$,
  $$values ('23514', '23514')$$,
  'Given a member or a person with no login, when has_login is changed either way, then it is refused'
);

select results_eq(
  $$select column_name, pg_temp.result_of(format(
             'insert into identity.users (id, has_login, %I) values (%L, false, %L)', column_name, pg_temp.id('x'), value))
      from (values ('id only', null), ('name', 'Xan'), ('phone', '+15556529009'), ('username', 'xan.b652')) x(column_name, value)
     where column_name <> 'id only'
    union all
    select 'id only', pg_temp.result_of(format('insert into identity.users (id, has_login) values (%L, false)', pg_temp.id('x')))
     order by 1$$,
  $$values ('id only', 'worked'), ('name', '23514 users_no_login_empty'), ('phone', '23514 users_no_login_empty'),
           ('username', '23514 users_no_login_empty')$$,
  'Given a person with no login, when their row holds a name, a phone or a username, then it is refused'
);

select results_eq(
  $$select identity.member_name(pg_temp.id('b'), bea), identity.member_phone(pg_temp.id('b'), bea),
           identity.member_name(pg_temp.id('a'), bea), identity.member_phone(pg_temp.id('a'), bea),
           identity.member_name(pg_temp.id('a'), pg_temp.id('ann')), identity.member_name(pg_temp.id('b'), pg_temp.id('ann'))
      from saved$$,
  $$values ('Bea', '+15556529002', null::text, null::text, 'Ann', null::text)$$,
  'Given an outside tech of B and a member of A, when their names are asked for the other business, then there is none'
);

select results_eq(
  $$select who, percents ->> 'tech_percent', percents ->> 'business_percent', percents ->> 'tech_owns'
      from saved, lateral (values
        (1, 'member with own percent', identity.split_percents(pg_temp.id('a'), pg_temp.id('ann'))),
        (2, 'member without one', identity.split_percents(pg_temp.id('a'), pg_temp.id('ned'))),
        (3, 'owner', identity.split_percents(pg_temp.id('a'), pg_temp.id('olive'))),
        (4, 'outside tech', identity.split_percents(pg_temp.id('a'), otis)),
        (5, 'outside tech of B', identity.split_percents(pg_temp.id('a'), bea))) x(n, who, percents)
     order by n$$,
  $$values ('member with own percent', '35', '40', 'false'), ('member without one', null, '40', 'false'),
           ('owner', null, '40', 'true'), ('outside tech', '45', '40', 'false'), ('outside tech of B', null, '40', 'false')$$,
  'Given a member with no percent of their own, when the split is asked, then it is still the business''s; an outside tech has their last share'
);

select results_eq(
  $$select pg_temp.noticed(pg_temp.id('ann'), 'job_changed'), pg_temp.noticed(pg_temp.id('mute'), 'job_changed'),
           pg_temp.noticed(otis, 'job_changed'), pg_temp.noticed(otis, 'job_offer')
      from saved$$,
  $$values ('true', 'false', 'false', 'false')$$,
  'Given a member with the notice switched off, when a notice is recorded, then there is still none, a member with it on gets theirs, and an outside tech gets none of any kind'
);

select results_eq(
  $$select b.rae, identity.phone_is_removed('+15556520006'), b.ann, identity.phone_is_removed('+15556520002'),
           identity.member_name(pg_temp.id('b'), s.rae_again), identity.member_name(pg_temp.id('b'), s.ann_elsewhere)
      from removed_before b, saved s$$,
  $$values (true, true, false, false, 'Rae Again', 'Ann Elsewhere')$$,
  'Given someone removed, when an outside tech is saved with their phone, then the check at SMS login answers the same as before'
);

select results_eq(
  $$select who, pg_temp.value_of(format('select identity.has_login(%L)', person))
      from saved, lateral (values (1, 'member', pg_temp.id('ann')), (2, 'outside tech', otis),
                                  (3, 'unknown', pg_temp.id('nobody'))) x(n, who, person)
     order by n$$,
  $$values ('member', 'true'), ('outside tech', 'false'), ('unknown', 'false')$$,
  'Given a member, an outside tech and an unknown id, when it is asked who has a login, then only the member has'
);

-- B714: a membership needs a login

-- result_of, run as a role. The role goes back with the rest.
create function pg_temp.result_as(as_role text, statement text) returns text language sql as $$
  select pg_temp.result_of(format('do %L', format('begin set local role %I; %s; end', as_role, statement)))
$$;

select results_eq(
  $$select who, person, pg_temp.result_as(role_name, format(
             'insert into identity.memberships (business_id, user_id, role_id) values (%L, %L, %L)', pg_temp.id('a'), person_id, pg_temp.id('tech')))
      from saved, (values (1, 'database owner', current_user::text collate "default"), (2, 'service_role', 'service_role')) r(n, who, role_name),
           lateral (values (1, 'no login', otis), (2, 'login', pg_temp.id('bob'))) p(m, person, person_id)
     order by n, m$$,
  $$values ('database owner', 'no login', '23503 memberships_login_fkey'), ('database owner', 'login', 'worked'),
           ('service_role', 'no login', '23503 memberships_login_fkey'), ('service_role', 'login', 'worked')$$,
  'Given a person with no login, when a membership is saved for them by the database owner or `service_role`, then 23503 by `memberships_login_fkey`'
);

select is(
  (select pg_temp.result_of(format('update identity.memberships set user_id = %L where user_id = %L', otis, pg_temp.id('ann'))) from saved),
  '23503 memberships_login_fkey',
  'Given a member, when their membership is changed to a person with no login, then 23503'
);

-- Ivy makes a business of her own, then joins business a by invite.
insert into auth.users (id, phone, phone_confirmed_at) values (pg_temp.id('ivy'), '+15556520007', now());
insert into identity.users (id, phone, name) values (pg_temp.id('ivy'), '+15556520007', 'Ivy');
insert into identity.invites (business_id, phone, name, tech_percent, token_hash, expires_at, invited_by) values
  (pg_temp.id('a'), '+15556520007', 'Ivy', 35, sha256('b714 ivy'), now() + interval '7 days', pg_temp.id('olive'));
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('ivy'), 'role', 'authenticated')::text, true);
create temp table ivy as
  select pg_temp.value_of(format('select identity.create_business(%L, %L, %L, 40::smallint) ->> %L',
                                 pg_temp.id('ivy locks'), 'Ivy Locks', 'America/New_York', 'outcome')) as made;
alter table ivy add column joined text;
update ivy set joined = pg_temp.value_of(format('select identity.join_invite(sha256(%L)) ->> %L', 'b714 ivy', 'outcome'));
select set_config('request.jwt.claims', '', true);
-- The key is read too: without it this line says nothing.
select results_eq(
  $$select exists (select 1 from pg_constraint where conrelid = 'identity.memberships'::regclass and conname = 'memberships_login_fkey'),
           made, joined,
           (select array_agg(r.key order by r.key) from identity.memberships m join identity.roles r on r.id = m.role_id
             where m.user_id = pg_temp.id('ivy') and m.active and m.deleted_at is null)
      from ivy$$,
  $$values (true, 'created', 'joined', array['owner', 'technician'])$$,
  'Given a person with a login, when they make a business or join by invite, then it works as before'
);

select results_eq(
  $$select conname::text collate "default", convalidated, pg_get_constraintdef(oid) from pg_constraint
     where conrelid = 'identity.memberships'::regclass and conname in ('memberships_login_fkey', 'memberships_user_id_fkey')
     order by conname$$,
  $$values ('memberships_login_fkey', true, 'FOREIGN KEY (user_id) REFERENCES identity.users(login_id) ON DELETE RESTRICT'),
           ('memberships_user_id_fkey', true, 'FOREIGN KEY (user_id) REFERENCES identity.users(id)')$$,
  'Given the keys, when `pg_constraint` is read, then `memberships_login_fkey` is validated and `memberships_user_id_fkey` is still there'
);

select * from finish();
rollback;
