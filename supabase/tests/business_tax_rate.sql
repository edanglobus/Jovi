-- B487 acceptance (Database): the business's saved tax rate.
-- Spec: agent-os/specs/2026-12-24-0350-saved-tax-rate
-- identity.businesses.tax_basis_points (null: none saved). identity.update_business takes
-- new_tax_basis_points integer default null (null keeps) and clear_tax_basis_points boolean default
-- false as its 12th and 13th values.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

-- Fixtures: Sam owns Sun Locks, with one job, a draft and a sent estimate and an invoice, all at 825.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000487a0', '+15550048710', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000487a0', '+15550048710', 'Sam');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000004870a', 'Sun Locks', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000487ad', '00000000-0000-0000-0000-00000004870a', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000004870a', '00000000-0000-0000-0000-0000000487ad', key
    from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000004870a', '00000000-0000-0000-0000-0000000487a0', '00000000-0000-0000-0000-0000000487ad');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000487e1', '00000000-0000-0000-0000-00000004870a', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000487f1', '00000000-0000-0000-0000-00000004870a', '+15551112222', 'Carla', '1 Main St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, quoted_price_cents)
  select ('00000000-0000-4000-8000-00000048700' || n)::uuid, '00000000-0000-0000-0000-00000004870a',
         '00000000-0000-0000-0000-0000000487f1', '00000000-0000-0000-0000-0000000487e1', '1 Main St',
         '00000000-0000-0000-0000-0000000487a0', 9743
    from generate_series(1, 2) n;
insert into jobs.estimates (id, business_id, job_id, number, version, status, tax_basis_points,
                            valid_days, subtotal_cents, tax_cents, total_cents, created_by)
  select ('00000000-0000-4000-8000-00000048710' || n)::uuid, '00000000-0000-0000-0000-00000004870a',
         ('00000000-0000-4000-8000-00000048700' || n)::uuid, 1000 + n, 1, 'draft', 825, 30, 9000, 743, 9743,
         '00000000-0000-0000-0000-0000000487a0'
    from generate_series(1, 2) n;
update jobs.estimates set status = 'sent', sent_at = now(), valid_until = now() + interval '30 days'
 where id = '00000000-0000-4000-8000-000000487102';
insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points,
                                subtotal_cents, tax_cents, total_cents, created_by)
  values ('00000000-0000-4000-8000-000000487201', '00000000-0000-0000-0000-00000004870a',
          '00000000-0000-4000-8000-000000487001', 1001, 1, 'draft', 825, 9000, 743, 9743,
          '00000000-0000-0000-0000-0000000487a0');

grant usage on schema extensions to jovi_api;

-- identity.update_business as the API for Sam, with the values after the business id. Answers the
-- outcome, or the SQLSTATE, so each line fails on its own.
create function pg_temp.update_with(args text) returns text language plpgsql as $$
declare
  answer text;
begin
  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-0000-0000-0000000487a0","role":"authenticated"}', true);
  set local role jovi_api;
  begin
    execute format('select identity.update_business(%L, %s) ->> ''outcome''',
      '00000000-0000-0000-0000-00000004870a', args) into answer;
  exception when others then
    answer := sqlstate;
  end;
  reset role;
  return answer;
end
$$;
-- The 11 values of before (nothing changes), then the two new ones.
create function pg_temp.rate(rate text, clear boolean default false) returns text language sql as $$
  select pg_temp.update_with(format(
    'null, null, false, null, null, false, null, false, null::smallint, null::boolean, %s, %L', rate, clear))
$$;
create function pg_temp.saved() returns text language plpgsql as $$
declare
  found text;
begin
  select coalesce(tax_basis_points::text, 'none') into found from identity.businesses
   where id = '00000000-0000-0000-0000-00000004870a';
  return found;
exception when undefined_column then
  return 'missing column';
end
$$;
-- 'ok' when the statement runs, else its SQLSTATE.
create function pg_temp.try(stmt text) returns text language plpgsql as $$
begin
  execute stmt;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;

select is(
  array[pg_temp.rate('10001'), pg_temp.rate('-1'), pg_temp.saved(),
        pg_temp.try($q$update identity.businesses set tax_basis_points = 10001
                        where id = '00000000-0000-0000-0000-00000004870a'$q$),
        pg_temp.try($q$update identity.businesses set tax_basis_points = -1
                        where id = '00000000-0000-0000-0000-00000004870a'$q$),
        (select bool_and(convalidated)::text from pg_constraint
          where conrelid = 'identity.businesses'::regclass and contype = 'c'
            and pg_get_constraintdef(oid) ~ '\mtax_basis_points\M')],
  array['invalid_tax_rate', 'invalid_tax_rate', 'none', '23514', '23514', 'true'],
  'Given a rate out of range, when identity.update_business is called with it, then it answers invalid_tax_rate and nothing is saved; when it is written directly, then the check refuses it'
);

select is(
  array[pg_temp.rate('825'),
        pg_temp.update_with('''Sun Keys'', null, false, null, null, false, null, false, null, false, null'),
        pg_temp.saved()],
  array['updated', 'updated', '825'],
  'Given the API version from before, when it calls identity.update_business with 11 values, then it works and the rate is kept'
);

create temp table before_rows on commit drop as
  select count(*) as n from audit.log where business_id = '00000000-0000-0000-0000-00000004870a';
select pg_temp.rate('700') as answer \gset
select pg_temp.rate('700') as answer \gset
select results_eq(
  $$select actor_user_id::text, after ->> 'tax_basis_points', table_name::text,
           (select count(*)::int from audit.log where business_id = '00000000-0000-0000-0000-00000004870a')
             - (select n::int from before_rows)
      from audit.log where business_id = '00000000-0000-0000-0000-00000004870a'
       and 'tax_basis_points' = any (changed_columns) and after ->> 'tax_basis_points' = '700'$$,
  $$values ('00000000-0000-0000-0000-0000000487a0', '700', 'identity.businesses', 1)$$,
  'Given the rate changes, then the audit log has one row with the owner as actor; the same rate sent again adds none'
);

create function pg_temp.documents() returns text[] language sql as $$
  select array_agg(row order by id) from (
    select id, concat_ws(' ', tax_basis_points, tax_cents, total_cents, updated_at) as row
      from jobs.estimates where business_id = '00000000-0000-0000-0000-00000004870a'
    union all
    select id, concat_ws(' ', tax_basis_points, tax_cents, total_cents, updated_at)
      from documents.invoices where business_id = '00000000-0000-0000-0000-00000004870a') d
$$;
create temp table documents_before on commit drop as select pg_temp.documents() as rows;
select is(
  array[pg_temp.rate('500'), pg_temp.saved(), pg_temp.rate('null', true), pg_temp.saved(),
        cardinality(pg_temp.documents())::text,
        (pg_temp.documents() = (select rows from documents_before))::text],
  array['updated', '500', 'updated', 'none', '3', 'true'],
  'Given a draft and a sent estimate and an invoice with a rate of 825, when the business''s rate is changed or cleared, then their rate, tax, total and updated_at are the same'
);

create function pg_temp.member_write() returns text language plpgsql as $$
declare
  answer text;
begin
  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-0000-0000-0000000487a0","role":"authenticated"}', true);
  set local role authenticated;
  begin
    update identity.businesses set tax_basis_points = 1 where id = '00000000-0000-0000-0000-00000004870a';
    answer := 'ok';
  exception when others then
    answer := sqlstate;
  end;
  reset role;
  return answer;
end
$$;
select is(
  array[array_to_string(array(
          select r::text from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
           where has_function_privilege(r, to_regprocedure(
             'identity.update_business(uuid,text,text,boolean,text,jsonb,boolean,jsonb,boolean,smallint,boolean,integer,boolean,boolean)')::oid, 'EXECUTE')
           order by r), ','),
        pg_temp.member_write()],
  array['jovi_api', '42501'],
  'Given the changed database function, then only jovi_api may run it, and a member can''t write the column directly'
);

select * from finish();
rollback;
