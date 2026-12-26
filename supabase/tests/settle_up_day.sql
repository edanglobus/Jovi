-- B195 acceptance (Database): the business's settle-up weekday.
-- Spec: agent-os/specs/2026-12-21-0630-settle-up-day
-- identity.businesses gets settle_up_weekday smallint not null default 5 (Friday), 0 Sunday to
-- 6 Saturday. The API calls identity.update_business(business, name, phone, clear_phone,
-- time_zone, address, clear_address, google_place, clear_google_place, settle_up_weekday) as
-- jovi_api with the caller's token claims set; null keeps the day. Both details answers and
-- analytics.history_months answer settle_up_weekday.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Fixtures, written as the database owner. Sam owns Sun Locks (A), Tom is its tech (job.accept);
-- Bea owns Bay Keys (B). Inserted without the new column: rows from before this change.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000195a0', '+15550019510', now()),
  ('00000000-0000-0000-0000-0000000195a1', '+15550019511', now()),
  ('00000000-0000-0000-0000-0000000195b0', '+15550019520', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000195a0', '+15550019510', 'Sam'),
  ('00000000-0000-0000-0000-0000000195a1', '+15550019511', 'Tom'),
  ('00000000-0000-0000-0000-0000000195b0', '+15550019520', 'Bea');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000001950a', 'Sun Locks', 'America/New_York'),
  ('00000000-0000-0000-0000-00000001950b', 'Bay Keys', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000195ad', '00000000-0000-0000-0000-00000001950a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000195ae', '00000000-0000-0000-0000-00000001950a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000195bd', '00000000-0000-0000-0000-00000001950b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000001950a'::uuid, '00000000-0000-0000-0000-0000000195ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000001950a', '00000000-0000-0000-0000-0000000195ae', 'job.accept'
  union all
  select '00000000-0000-0000-0000-00000001950b', '00000000-0000-0000-0000-0000000195bd', key
    from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000001950a', '00000000-0000-0000-0000-0000000195a0', '00000000-0000-0000-0000-0000000195ad', null),
  ('00000000-0000-0000-0000-00000001950a', '00000000-0000-0000-0000-0000000195a1', '00000000-0000-0000-0000-0000000195ae', 35),
  ('00000000-0000-0000-0000-00000001950b', '00000000-0000-0000-0000-0000000195b0', '00000000-0000-0000-0000-0000000195bd', null);

grant usage on schema extensions to jovi_api;

create temp table answers (label text primary key, answer text);
grant all on answers to jovi_api, authenticated;

-- plpgsql, so the file loads before the column exists (the tests then fail, not the file).
create function pg_temp.day(business uuid) returns text language plpgsql as $$
declare
  found text;
begin
  execute 'select settle_up_weekday::text from identity.businesses where id = $1'
    into found using business;
  return found;
exception
  when undefined_column then return 'missing column';
end
$$;

-- Calls update_business as the API for one caller with only a settle-up day, and keeps the
-- outcome and the answer's day, or the error code. A missing function is kept as such.
create function pg_temp.try_day(label text, person uuid, weekday smallint)
returns void language plpgsql as $$
declare
  result jsonb;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  begin
    execute 'select identity.update_business($1, null, null, false, null, null, false, null, false, $2)'
      into result using '00000000-0000-0000-0000-00000001950a'::uuid, weekday;
    insert into answers values (label, coalesce(result ->> 'outcome', 'no outcome') || ' '
      || coalesce(result -> 'business' ->> 'settle_up_weekday', 'no day'));
  exception
    when undefined_function then insert into answers values (label, 'missing function');
    when others then insert into answers values (label, 'error ' || sqlstate);
  end;
  execute 'reset role';
end
$$;

create function pg_temp.day_audits() returns table (before_day text, after_day text)
  language sql as $$
  select before ->> 'settle_up_weekday', after ->> 'settle_up_weekday'
    from audit.log
   where business_id = '00000000-0000-0000-0000-00000001950a'
     and action = 'identity.businesses.update'
     and 'settle_up_weekday' = any (changed_columns)
$$;

-- The column

select col_not_null('identity', 'businesses', 'settle_up_weekday',
  'Given identity.businesses, when its columns are read, then settle_up_weekday is not null');

select col_default_is('identity', 'businesses', 'settle_up_weekday', '5',
  'Given a new business, when it is made, then its settle-up day is 5 (Friday)');

select is(pg_temp.day('00000000-0000-0000-0000-00000001950a'), '5',
  'Given a business that existed before this change, when the owner reads its details, then its weekday is 5 (Friday)');

select throws_ok(
  $$update identity.businesses set settle_up_weekday = 7
     where id = '00000000-0000-0000-0000-00000001950a'$$,
  '23514', null,
  'Given identity.businesses, when settle_up_weekday is 7, then the check refuses it (0 to 6 only)'
);

select has_function(
  'identity', 'update_business',
  array['uuid', 'text', 'text', 'boolean', 'text', 'jsonb', 'boolean', 'jsonb', 'boolean', 'smallint', 'boolean', 'integer', 'boolean', 'boolean'],
  'Given the database, when the business details function is looked up, then identity.update_business takes new_settle_up_weekday'
);

-- Who may change it

select pg_temp.try_day('tech saves', '00000000-0000-0000-0000-0000000195a1', 1::smallint);

select results_eq(
  $$select (select answer from answers where label = 'tech saves'),
           pg_temp.day('00000000-0000-0000-0000-00000001950a')$$,
  $$values ('error 42501', '5')$$,
  'Given a tech of business A, when they send settleUpWeekday, then they are refused and the day is unchanged'
);

select pg_temp.try_day('owner saves', '00000000-0000-0000-0000-0000000195a0', 1::smallint);

select results_eq(
  $$select (select answer from answers where label = 'owner saves'),
           pg_temp.day('00000000-0000-0000-0000-00000001950a')$$,
  $$values ('updated 1', '1')$$,
  'Given the owner sends { settleUpWeekday: 1 }, when it saves, then the day is 1 and the answer has settle_up_weekday 1'
);

-- The audit log

select pg_temp.try_day('owner saves again', '00000000-0000-0000-0000-0000000195a0', 1::smallint);

select results_eq(
  $$select * from pg_temp.day_audits()$$,
  $$values ('5', '1')$$,
  'Given the day changes from 5 to 1, when it saves, then the audit log has one row with old 5 and new 1; sending 1 again writes no audit row'
);

select results_eq(
  $$select column_name::text, personal from audit.columns
     where table_name = 'identity.businesses' and column_name = 'settle_up_weekday'$$,
  $$values ('settle_up_weekday', false)$$,
  'Given the new column, when audit.columns is read, then it is listed, not personal'
);

-- History months, for a tech too

select set_config('request.jwt.claims',
  json_build_object('sub', '00000000-0000-0000-0000-0000000195a1', 'role', 'authenticated')::text, true);
set local role jovi_api;
select is(
  analytics.history_months('00000000-0000-0000-0000-00000001950a') ->> 'settle_up_weekday', '1',
  'Given business A''s day is Monday, when a tech of business A reads History months, then the answer has settle_up_weekday 1'
);
reset role;

-- RLS: a member of business B

select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000195b0',
  'business_id', '00000000-0000-0000-0000-00000001950b',
  'permissions', (select json_agg(key) from identity.permissions))::text, true);
set local role authenticated;

select is(
  (select count(*)::int from identity.businesses where id = '00000000-0000-0000-0000-00000001950a'),
  0,
  'Given the database (RLS), when a member of business B selects business A''s row, then they see nothing'
);

do $$
declare
  changed int;
begin
  update identity.businesses set settle_up_weekday = 3
   where id = '00000000-0000-0000-0000-00000001950a';
  get diagnostics changed = row_count;
  insert into answers values ('b updates a', changed::text || ' rows');
exception
  when undefined_column then insert into answers values ('b updates a', 'missing column');
  when insufficient_privilege then insert into answers values ('b updates a', 'refused');
end
$$;
reset role;

select ok(
  (select answer from answers where label = 'b updates a') in ('0 rows', 'refused'),
  'Given the database (RLS), when a member of business B updates business A''s settle-up day, then they change nothing (refused or no row)'
);

select is(pg_temp.day('00000000-0000-0000-0000-00000001950a'), '1',
  'Given a member of business B tried to change business A''s day, when A is read, then its day is still 1');

select * from finish();
rollback;
