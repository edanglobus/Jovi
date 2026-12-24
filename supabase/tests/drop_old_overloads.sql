-- B576 acceptance: the old overloads of three functions are gone, the newer ones keep their grants.
-- Spec: agent-os/specs/2026-12-24-0641-email-change-limit
-- The (kept) line, same answers from the newer ones, is in the tests that call them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

-- Every overload of the three names, so an old one that comes back fails both tests.
create temp table overloads as
  select p.oid, format('%s.%s', n.nspname, p.proname) collate "default" as name, p.pronargs::int as arguments
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where (n.nspname, p.proname) in
         (('dispatch', 'send_offers'), ('identity', 'create_invite'), ('identity', 'resend_invite'));

select results_eq(
  $$select name, arguments from overloads order by name, arguments$$,
  $$values ('dispatch.send_offers', 4), ('identity.create_invite', 7), ('identity.resend_invite', 6)$$,
  'Given the migrated database, when its functions are read, then `dispatch.send_offers`, `identity.create_invite` and `identity.resend_invite` each exist once, with 4, 7 and 6 arguments'
);

select results_eq(
  $$select o.name, array(select r from unnest(array['jovi_api', 'anon', 'authenticated', 'service_role']) r
                          where has_function_privilege(r, o.oid, 'execute'))
      from overloads o order by o.name, o.arguments$$,
  $$values ('dispatch.send_offers', array['jovi_api']), ('identity.create_invite', array['jovi_api']),
           ('identity.resend_invite', array['jovi_api'])$$,
  'Given the three functions that stay, when their grants are read, then `jovi_api` may run them, and anon, authenticated and service_role may not'
);

select * from finish();
rollback;
