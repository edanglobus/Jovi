-- B454 acceptance "Which logo" and "Permissions": files.logo_for_invoice, the path of the logo an
-- invoice PDF was asked with. Run by the queue handler as jovi_api, with no caller.
-- Spec: agent-os/specs/2026-12-26-1700-invoice-logo
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000454' || tag)::uuid
$$;
create function pg_temp.path(business text, logo text) returns text language sql immutable as $$
  select pg_temp.id(business) || '/' || pg_temp.id(logo)
$$;

-- Fixtures, written as the database owner. Olive owns Key Pro (A); Shut Locks (C) is closed.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550045400', now());
insert into identity.users (id, phone, name) values (pg_temp.id('a00'), '+15550045400', 'Olive');
insert into identity.businesses (id, name, time_zone, deleted_at) values
  (pg_temp.id('00a'), 'Key Pro', 'America/New_York', null),
  (pg_temp.id('00c'), 'Shut Locks', 'America/Chicago', now());

-- c01 ready, c02 replaced, c03 pending, c04 removed, c05 replaced with its file removed,
-- c06 ready of the closed business.
insert into files.business_logos (id, business_id, file_name, mime_type, size_bytes, status,
                                  uploaded_by, ready_at, ended_at, file_removed_at)
select pg_temp.id(logo), pg_temp.id(business), 'logo.png', 'image/png', 1000, status,
       pg_temp.id('a00'), case when status <> 'pending' then now() end,
       case when status in ('replaced', 'removed') then now() end,
       case when gone then now() end
  from (values ('c01', '00a', 'ready', false), ('c02', '00a', 'replaced', false),
               ('c03', '00a', 'pending', false), ('c04', '00a', 'removed', false),
               ('c05', '00a', 'replaced', true), ('c06', '00c', 'ready', false))
       as logos(logo, business, status, gone);

select results_eq(
  $$select logo, files.logo_for_invoice(pg_temp.id(business), pg_temp.id(logo))
      from (values ('c01', '00a'), ('c02', '00a'), ('c03', '00a'), ('c04', '00a'), ('c05', '00a'),
                   ('c99', '00a'), ('c06', '00c')) as asked(logo, business)
     order by logo$$,
  format(
    $$values ('c01', %L::text), ('c02', %L::text), ('c03', null::text), ('c04', null::text),
             ('c05', null::text), ('c06', null::text), ('c99', null::text)$$,
    pg_temp.path('00a', 'c01'), pg_temp.path('00a', 'c02')),
  'Given a ready or a replaced logo of the business, when files.logo_for_invoice runs, then it answers its path; a pending or removed one, one whose file was removed, an unknown id or a closed business answers null'
);

-- The API role with a person's claims: it may run the function, the function refuses the caller.
grant usage on schema extensions to jovi_api;
select set_config('request.jwt.claims',
  json_build_object('sub', pg_temp.id('a00'), 'role', 'authenticated')::text, true);
select throws_ok(
  $$select files.logo_for_invoice('00000000-0000-0000-0000-00000045400a',
                                  '00000000-0000-0000-0000-000000454c01')$$,
  '42501', null,
  'Given a call with a person''s claims, when files.logo_for_invoice runs, then it is refused with 42501'
);

select results_eq(
  $$select has_function_privilege('jovi_api', p.oid, 'execute'),
           has_function_privilege('authenticated', p.oid, 'execute'),
           has_function_privilege('anon', p.oid, 'execute'),
           has_function_privilege('service_role', p.oid, 'execute'),
           p.prosecdef
      from pg_proc p where p.oid = 'files.logo_for_invoice(uuid,uuid)'::regprocedure$$,
  $$values (true, false, false, false, true)$$,
  'authenticated, anon and service_role may not run it; only jovi_api'
);

select * from finish();
rollback;
