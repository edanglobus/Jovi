-- B73 acceptance: a person's push tokens (messaging.push_tokens), its functions and the account
-- delete trigger. Spec: agent-os/specs/2026-12-22-1500-real-push
-- The API calls register and remove as jovi_api with the caller's claims, tokens_of and forget
-- as jovi_api with no claims. Helpers catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

grant usage on schema extensions to jovi_api, authenticated;

-- Ids end in 000000073xxx. None of these people has a membership: a token is not business data.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000073' || s)::uuid
$$;
create function pg_temp.ann() returns uuid language sql immutable as $$ select pg_temp.id('0a1') $$;
create function pg_temp.ben() returns uuid language sql immutable as $$ select pg_temp.id('0b0') $$;
create function pg_temp.cam() returns uuid language sql immutable as $$ select pg_temp.id('0c0') $$;
create function pg_temp.dee() returns uuid language sql immutable as $$ select pg_temp.id('0d0') $$;
create function pg_temp.token(n text) returns text language sql immutable as $$
  select 'ExponentPushToken[b73-token-' || n || ']'
$$;

insert into auth.users (id)
  select p from unnest(array[pg_temp.ann(), pg_temp.ben(), pg_temp.cam(), pg_temp.dee()]) p;
insert into identity.users (id, name)
  values (pg_temp.ann(), 'Ann'), (pg_temp.ben(), 'Ben'), (pg_temp.cam(), 'Cam'),
         (pg_temp.dee(), 'Dee');
-- They are logged in: a token saved with no session counts only then (B512).
insert into auth.sessions (user_id)
  select p from unnest(array[pg_temp.ann(), pg_temp.ben(), pg_temp.cam(), pg_temp.dee()]) p;

-- Runs one statement as a role, with that person's claims (null: no caller). SQLSTATE or 'ok'.
create function pg_temp.state_as(who text, person uuid, statement text) returns text
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    coalesce(json_build_object('sub', person, 'role', 'authenticated')::text, ''), true);
  execute format('set local role %I', who);
  execute statement;
  reset role;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;
create function pg_temp.save(person uuid, token text) returns text language sql as $$
  select pg_temp.state_as('jovi_api', person,
    format('select messaging.register_push_token(%L)', token))
$$;
create function pg_temp.remove(person uuid, token text) returns text language sql as $$
  select pg_temp.state_as('jovi_api', person,
    format('select messaging.remove_push_token(%L)', token))
$$;
-- The tokens a push to this person would go to, sorted; null when the call fails.
create function pg_temp.tokens_of(person uuid) returns text[] language plpgsql as $$
declare
  answer text[];
begin
  perform set_config('request.jwt.claims', '', true);
  set local role jovi_api;
  execute 'select coalesce(array_agg(t order by t), ''{}'')
             from unnest(messaging.push_tokens_of($1)) t' into answer using person;
  reset role;
  return answer;
exception when others then
  return null;
end
$$;
-- One boolean query as the database owner; false when it fails.
create function pg_temp.yes(query text) returns boolean language plpgsql as $$
declare
  answer boolean;
begin
  execute query into answer;
  return coalesce(answer, false);
exception when others then
  return false;
end
$$;

select is(
  array[pg_temp.save(pg_temp.ann(), pg_temp.token('phone')),
        array_to_string(pg_temp.tokens_of(pg_temp.ann()), ',')],
  array['ok', pg_temp.token('phone')],
  'Given a signed-in person with no business, when they save an Expo push token, then their next push goes to that token'
);

-- now() is the same in one transaction, so the first save is moved into the past.
create temp table first_row (id uuid, created_at timestamptz);
select pg_temp.yes($$
  with moved as (
    update messaging.push_tokens
       set created_at = now() - interval '3 days', updated_at = now() - interval '3 days'
     where token = pg_temp.token('phone') returning id, created_at)
  , kept as (insert into first_row select * from moved returning 1)
  select count(*) > 0 from kept
$$);
select count(pg_temp.save(pg_temp.ann(), pg_temp.token('phone')));
select ok(
  pg_temp.yes($$
    select count(*) = 1
           and bool_and(p.id = f.id and p.created_at = f.created_at
                        and p.updated_at > now() - interval '1 minute')
      from messaging.push_tokens p, first_row f
     where p.user_id = pg_temp.ann()
  $$),
  'Given a person saved a token, when they save the same token again, then they still have one row for it (only updated_at moves)'
);

select count(pg_temp.save(pg_temp.ben(), pg_temp.token('phone')));
select ok(
  pg_temp.tokens_of(pg_temp.ann()) = '{}'::text[]
  and pg_temp.tokens_of(pg_temp.ben()) = array[pg_temp.token('phone')],
  'Given person A saved a token, when person B saves the same token, then the token is B''s only: A''s pushes no longer go to it'
);

-- Cam's 10 tokens. Number 05 is made the oldest by updated_at (not the first one created).
select count(pg_temp.save(pg_temp.cam(), pg_temp.token(lpad(n::text, 2, '0'))))
  from generate_series(1, 10) n;
select pg_temp.yes($$
  with moved as (
    update messaging.push_tokens
       set updated_at = now() - case when token = pg_temp.token('05') then interval '30 days'
                                     else interval '1 day' end
     where user_id = pg_temp.cam() returning 1)
  select count(*) = 10 from moved
$$);
select count(pg_temp.save(pg_temp.cam(), pg_temp.token('11')));
select is(
  pg_temp.tokens_of(pg_temp.cam()),
  (select array_agg(pg_temp.token(lpad(n::text, 2, '0')) order by n)
     from generate_series(1, 11) n where n <> 5),
  'Given a person has 10 tokens, when they save an 11th, then the oldest (by updated_at) is gone and they keep 10'
);

select count(pg_temp.save(pg_temp.ann(), pg_temp.token('tablet')));
select count(pg_temp.save(pg_temp.ann(), pg_temp.token('watch')));
select is(
  array[pg_temp.remove(pg_temp.ann(), pg_temp.token('watch')),
        array_to_string(pg_temp.tokens_of(pg_temp.ann()), ',')],
  array['ok', pg_temp.token('tablet')],
  'Given a person saved a token, when they remove it, then their pushes no longer go to it'
);
select is(
  array[pg_temp.remove(pg_temp.ben(), pg_temp.token('tablet')),
        array_to_string(pg_temp.tokens_of(pg_temp.ann()), ',')],
  array['ok', pg_temp.token('tablet')],
  'Given person A saved a token, when person B removes that token, then A still gets pushes on it'
);
select is(
  array[pg_temp.remove(pg_temp.ann(), pg_temp.token('nobody')),
        array_to_string(pg_temp.tokens_of(pg_temp.ann()), ','),
        array_to_string(pg_temp.tokens_of(pg_temp.ben()), ',')],
  array['ok', pg_temp.token('tablet'), pg_temp.token('phone')],
  'Given a token no one saved, when a person removes it, then nothing changes'
);

-- The real delete (B323), for a person with no business.
select count(pg_temp.save(pg_temp.dee(), pg_temp.token('dee')));
create temp table before_delete as select pg_temp.tokens_of(pg_temp.dee()) as tokens;
select count(pg_temp.state_as('jovi_api', pg_temp.dee(), 'select identity.delete_my_account(true)'));
select ok(
  (select tokens = array[pg_temp.token('dee')] from before_delete)
  and pg_temp.yes($$
    select (select deleted_at is not null from identity.users where id = pg_temp.dee())
       and not exists (select 1 from messaging.push_tokens where user_id = pg_temp.dee())
       and exists (select 1 from messaging.push_tokens where user_id = pg_temp.ann())
  $$),
  'Given a person deleted their account, when the delete commits, then their push tokens are gone'
);

select ok(
  pg_temp.save(pg_temp.dee(), pg_temp.token('dee-after')) = '42501'
  and pg_temp.yes($$
    select not exists (select 1 from messaging.push_tokens where user_id = pg_temp.dee())
  $$),
  'Given a person deleted their account, when a token is saved with their claims, then it is refused and nothing is saved'
);

select is(
  array[pg_temp.state_as('jovi_api', null,
          format('select messaging.forget_push_tokens(array[%L])', pg_temp.token('tablet'))),
        array_to_string(pg_temp.tokens_of(pg_temp.ann()), ','),
        array_to_string(pg_temp.tokens_of(pg_temp.ben()), ',')],
  array['ok', '', pg_temp.token('phone')],
  'Given Expo says a phone is gone, when the API forgets its token with no caller, then only that token is gone'
);

select ok(
  to_regclass('messaging.push_tokens') is not null
  and not exists (
    select 1
      from (values ('anon'), ('authenticated'), ('jovi_api')) r(who)
      cross join (values ('select'), ('insert'), ('update'), ('delete')) p(action)
     where has_table_privilege(r.who, 'messaging.push_tokens', p.action)
  )
  and (select c.relrowsecurity from pg_class c where c.oid = to_regclass('messaging.push_tokens'))
  and not exists (select 1 from pg_policies
                   where schemaname = 'messaging' and tablename = 'push_tokens')
  and pg_temp.state_as('jovi_api', pg_temp.ann(), 'select * from messaging.push_tokens') = '42501'
  and pg_temp.state_as('authenticated', pg_temp.ann(),
        'delete from messaging.push_tokens') = '42501',
  'Given the jovi_api role or a signed-in person, when they read or write messaging.push_tokens directly, then it is refused (no grant, RLS on, no policy)'
);

select ok(
  to_regprocedure('messaging.push_tokens_of(uuid)') is not null
  and to_regprocedure('messaging.forget_push_tokens(text[])') is not null
  and pg_temp.state_as('authenticated', pg_temp.ann(),
        format('select messaging.push_tokens_of(%L)', pg_temp.ben())) = '42501'
  and pg_temp.state_as('authenticated', pg_temp.ann(),
        format('select messaging.forget_push_tokens(array[%L])', pg_temp.token('phone'))) = '42501',
  'Given a signed-in person, when they call messaging.push_tokens_of or messaging.forget_push_tokens, then it is refused'
);

select ok(
  pg_temp.state_as('jovi_api', pg_temp.ann(),
    format('select messaging.push_tokens_of(%L)', pg_temp.ben())) = '42501'
  and pg_temp.state_as('jovi_api', pg_temp.ann(),
    format('select messaging.forget_push_tokens(array[%L])', pg_temp.token('phone'))) = '42501'
  and pg_temp.tokens_of(pg_temp.ben()) = array[pg_temp.token('phone')],
  'Given jovi_api with a caller''s claims, when it calls messaging.push_tokens_of or messaging.forget_push_tokens, then it is refused (asSystem only) and nothing changes'
);

select ok(
  pg_temp.yes($$
    select c.confdeltype = 'r'
      from pg_constraint c
     where c.conrelid = 'messaging.push_tokens'::regclass and c.contype = 'f'
       and c.confrelid = 'identity.users'::regclass
  $$),
  'Given messaging.push_tokens, when its foreign key to identity.users is read, then it is on delete restrict'
);

-- B512: a token gets pushes only while the session that saved it lives.
-- Spec: agent-os/specs/2026-12-23-2110-push-stops-dead-session
-- Eve and Fay have no business; 0e1 to 0e4 are owner and tech of A, owner and tech of B.
insert into auth.users (id) select pg_temp.id(p) from unnest(array['0e0','0f0','0e1','0e2','0e3','0e4']) p;
insert into identity.users (id, name)
  select pg_temp.id(p), 'Person ' || p from unnest(array['0e0','0f0','0e1','0e2','0e3','0e4']) p;
insert into identity.businesses (id, name, time_zone)
  values (pg_temp.id('00a'), 'A Locks', 'America/New_York'),
         (pg_temp.id('00b'), 'B Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name)
  values (pg_temp.id('1a0'), pg_temp.id('00a'), 'owner', 'Owner'),
         (pg_temp.id('1a1'), pg_temp.id('00a'), 'technician', 'Tech'),
         (pg_temp.id('1b0'), pg_temp.id('00b'), 'owner', 'Owner'),
         (pg_temp.id('1b1'), pg_temp.id('00b'), 'technician', 'Tech');
insert into identity.memberships (business_id, user_id, role_id, tech_percent)
  values (pg_temp.id('00a'), pg_temp.id('0e1'), pg_temp.id('1a0'), null),
         (pg_temp.id('00a'), pg_temp.id('0e2'), pg_temp.id('1a1'), 35),
         (pg_temp.id('00b'), pg_temp.id('0e3'), pg_temp.id('1b0'), null),
         (pg_temp.id('00b'), pg_temp.id('0e4'), pg_temp.id('1b1'), 35);

create function pg_temp.log_in(person text, session text) returns void language sql as $$
  insert into auth.sessions (id, user_id) values (pg_temp.id(session), pg_temp.id(person))
$$;
create function pg_temp.end_session(session text) returns void language sql as $$
  delete from auth.sessions where id = pg_temp.id(session)
$$;
-- The API's save: the token, and the session of the caller's access token.
create function pg_temp.save_in(person text, token text, session text) returns text language sql as $$
  select pg_temp.state_as('jovi_api', pg_temp.id(person),
    format('select messaging.register_push_token(%L, %L::uuid)', pg_temp.token(token), pg_temp.id(session)))
$$;
-- Where a push to this person goes now, as short names: 'phone,tablet', '' for nowhere.
create function pg_temp.goes_to(person text) returns text language sql as $$
  select replace(replace(array_to_string(pg_temp.tokens_of(pg_temp.id(person)), ','),
                         'ExponentPushToken[b73-token-', ''), ']', '')
$$;
-- What each step gave, in order. A test runs its steps one by one, then compares the list.
create temp table steps (test text, n serial, gave text);

select pg_temp.log_in('0e0', s) from unnest(array['501', '502', '503']) s;
insert into steps (test, gave) select 'ends', pg_temp.save_in('0e0', 'e-deleted', '501');
insert into steps (test, gave) select 'ends', pg_temp.save_in('0e0', 'e-passed', '502');
insert into steps (test, gave) select 'ends', pg_temp.save_in('0e0', 'e-later', '503');
update auth.sessions set not_after = now() + interval '1 day'
 where id in (pg_temp.id('502'), pg_temp.id('503'));
insert into steps (test, gave) select 'ends', pg_temp.goes_to('0e0');
select pg_temp.end_session('501');
insert into steps (test, gave) select 'ends', pg_temp.goes_to('0e0');
update auth.sessions set not_after = now() - interval '1 second' where id = pg_temp.id('502');
insert into steps (test, gave) select 'ends', pg_temp.goes_to('0e0');
select is(
  (select array_agg(gave order by n) from steps where test = 'ends'),
  array['ok', 'ok', 'ok', 'e-deleted,e-later,e-passed', 'e-later,e-passed', 'e-later'],
  'Given a token saved in a session, when that session''s row is deleted or its not_after has passed, then the person''s pushes no longer go to it; with a live session they do'
);

select pg_temp.log_in('0f0', s) from unnest(array['511', '512']) s;
insert into steps (test, gave) select 'two', pg_temp.save_in('0f0', 'f-one', '511');
insert into steps (test, gave) select 'two', pg_temp.save_in('0f0', 'f-two', '512');
select pg_temp.end_session('511');
insert into steps (test, gave) select 'two', pg_temp.goes_to('0f0');
select is(
  (select array_agg(gave order by n) from steps where test = 'two'),
  array['ok', 'ok', 'f-two'],
  'Given a person with two phones, when one phone''s session ends, then the other phone still gets pushes'
);

-- The last two steps: the save wrote the new session over the ended one.
select pg_temp.log_in('0f0', '513');
insert into steps (test, gave) select 'again', pg_temp.goes_to('0f0');
insert into steps (test, gave) select 'again', pg_temp.save_in('0f0', 'f-one', '513');
insert into steps (test, gave) select 'again', pg_temp.goes_to('0f0');
select pg_temp.end_session('513');
insert into steps (test, gave) select 'again', pg_temp.goes_to('0f0');
select is(
  (select array_agg(gave order by n) from steps where test = 'again'),
  array['f-two', 'ok', 'f-one,f-two', 'f-two'],
  'Given a token whose session ended, when the person logs in again on that phone and saves it, then pushes go to it again'
);

-- save() is the one-argument call of the API version still running.
-- Every session of Fay has ended: like a tech turned off before this change.
select pg_temp.end_session('512');
insert into steps (test, gave) select 'none', pg_temp.save(pg_temp.id('0f0'), pg_temp.token('f-old'));
insert into steps (test, gave) select 'none', pg_temp.goes_to('0f0');
select pg_temp.log_in('0f0', s) from unnest(array['514', '515']) s;
insert into steps (test, gave) select 'none', pg_temp.goes_to('0f0');
update auth.sessions set not_after = now() - interval '1 second' where user_id = pg_temp.id('0f0');
insert into steps (test, gave) select 'none', pg_temp.goes_to('0f0');
update auth.sessions set not_after = null where user_id = pg_temp.id('0f0');
insert into steps (test, gave) select 'none', pg_temp.goes_to('0f0');
insert into steps (test, gave) select 'none', pg_temp.save_in('0f0', 'f-old', '514');
insert into steps (test, gave) select 'none', pg_temp.goes_to('0f0');
-- 515 still lives, but the token is tied to 514 now.
select pg_temp.end_session('514');
insert into steps (test, gave) select 'none', pg_temp.goes_to('0f0');
select is(
  (select array_agg(gave order by n) from steps where test = 'none'),
  array['ok', '', 'f-old', '', 'f-old', 'ok', 'f-old', ''],
  'Given a token saved with no session (before this change, or by the API version still running), when a push is sent, then it goes only while the person has some live session; the phone''s next save adds the session'
);

-- Fay (B) uses Eve's (A's) live session 503, then tries to remove Eve's token.
insert into steps (test, gave) select 'other', pg_temp.save_in('0f0', 'f-stolen', '503');
insert into steps (test, gave) select 'other', pg_temp.goes_to('0f0');
insert into steps (test, gave) select 'other', pg_temp.remove(pg_temp.id('0f0'), pg_temp.token('e-later'));
insert into steps (test, gave) select 'other', pg_temp.goes_to('0e0');
select pg_temp.end_session('503');
insert into steps (test, gave) select 'other', pg_temp.goes_to('0e0');
select is(
  (select array_agg(gave order by n) from steps where test = 'other'),
  array['ok', '', 'ok', 'e-later', ''],
  'Given person B, when they call save or remove with a session or token of person A, then A''s session never counts for B''s token, and B''s remove leaves A''s token as it was'
);

-- A save on its way when its session ended: the access token still works for up to an hour.
-- Not live: 531 is deleted, 533 has passed, 534 is Eve's. A live one (535) takes over from 532.
select pg_temp.log_in('0f0', s) from unnest(array['531', '532', '533', '535']) s;
select pg_temp.log_in('0e0', '534');
insert into steps (test, gave) select 'late', pg_temp.save_in('0f0', 'f-late', '532');
select pg_temp.end_session('531');
update auth.sessions set not_after = now() - interval '1 second' where id = pg_temp.id('533');
insert into steps (test, gave) select 'late', pg_temp.save_in('0f0', 'f-late', '531');
insert into steps (test, gave) select 'late', pg_temp.goes_to('0f0');
insert into steps (test, gave) select 'late', pg_temp.save_in('0f0', 'f-late', '533');
insert into steps (test, gave) select 'late', pg_temp.goes_to('0f0');
insert into steps (test, gave) select 'late', pg_temp.save_in('0f0', 'f-late', '534');
insert into steps (test, gave) select 'late', pg_temp.goes_to('0f0');
insert into steps (test, gave) select 'late', pg_temp.save_in('0f0', 'f-late', '535');
select pg_temp.end_session('532');
insert into steps (test, gave) select 'late', pg_temp.goes_to('0f0');
select pg_temp.end_session('535');
insert into steps (test, gave) select 'late', pg_temp.goes_to('0f0');
select is(
  (select array_agg(gave order by n) from steps where test = 'late'),
  array['ok', 'ok', 'f-late', 'ok', 'f-late', 'ok', 'f-late', 'ok', 'f-late', ''],
  'Given a token tied to a live session, when a late save by the same person comes from a session that is not live, then the live session stays and pushes still go to it; a save from another live session takes over'
);

select pg_temp.log_in('0e' || n, '52' || n) from generate_series(1, 4) n;
insert into steps (test, gave)
  select 'roles', pg_temp.save_in('0e' || n, 'r' || n, '52' || n) from generate_series(1, 4) n;
insert into steps (test, gave) select 'roles', pg_temp.goes_to('0e' || n) from generate_series(1, 4) n;
select pg_temp.end_session('52' || n) from generate_series(1, 4) n;
insert into steps (test, gave) select 'roles', pg_temp.goes_to('0e' || n) from generate_series(1, 4) n;
select is(
  (select array_agg(gave order by n) from steps where test = 'roles'),
  array['ok', 'ok', 'ok', 'ok', 'r1', 'r2', 'r3', 'r4', '', '', '', ''],
  'Given an owner or a tech, in business A or B, when their session ends, then the same rule holds: no role and no business is read'
);

-- One register_push_token only: a second one would make the one-argument call ambiguous.
select ok(
  (select array_agg(p.oid::regprocedure::text) from pg_proc p
    where p.pronamespace = 'messaging'::regnamespace and p.proname = 'register_push_token')
    = array['messaging.register_push_token(text,uuid)']
  and pg_temp.yes($$
    select not has_function_privilege('anon', f, 'execute')
           and not has_function_privilege('authenticated', f, 'execute')
           and has_function_privilege('jovi_api', f, 'execute')
      from (values ('messaging.register_push_token(text,uuid)')) v(f)
  $$)
  and pg_temp.state_as('jovi_api', pg_temp.ann(),
        format('select messaging.push_tokens_of(%L)', pg_temp.ann())) = '42501'
  and pg_temp.state_as('authenticated', pg_temp.ann(),
        format('select messaging.push_tokens_of(%L)', pg_temp.ann())) = '42501'
  and pg_temp.state_as('jovi_api', pg_temp.ann(),
        'update messaging.push_tokens set session_id = null') = '42501'
  and pg_temp.state_as('authenticated', pg_temp.ann(),
        'update messaging.push_tokens set session_id = null') = '42501',
  'Given a signed-in person or a caller''s claims, when they call push_tokens_of or write push_tokens directly, then it is refused as before'
);

select * from finish();
rollback;
