-- B73 acceptance: a person's push tokens (messaging.push_tokens), its functions and the account
-- delete trigger. Spec: agent-os/specs/2026-12-22-1500-real-push
-- The API calls register and remove as jovi_api with the caller's claims, tokens_of and forget
-- as jovi_api with no claims. Helpers catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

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

select * from finish();
rollback;
