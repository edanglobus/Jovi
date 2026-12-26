-- Seed for the restore test (scripts/restore/restore.db.test.mjs): two businesses, their people,
-- jobs, ledger entries, one settlement, one erased customer, one erased member, one deleted
-- account and one closed business. Fake data only. Never apply this to a real database.
-- Spec: agent-os/specs/2026-12-15-1110-restore-test, agent-os/specs/2026-12-18-2231-re-erase-after-restore,
-- agent-os/specs/2026-12-22-1601-restore-reerase-people,
-- agent-os/specs/2026-12-22-1806-restore-closed-businesses,
-- agent-os/specs/2026-12-22-2105-restore-login-wiped,
-- agent-os/specs/2026-12-25-2200-job-by-link (b652.md)

insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000183a0', '+15550018300', now()),
  ('00000000-0000-0000-0000-0000000183a1', '+15550018301', now()),
  ('00000000-0000-0000-0000-0000000183b0', '+15550018310', now()),
  ('00000000-0000-0000-0000-0000000183b1', '+15550018311', now()),
  ('00000000-0000-0000-0000-0000000183b2', '+15550018312', now()),
  ('00000000-0000-0000-0000-0000000183b3', '+15550018313', now());
-- Ray (a2) was erased by Key Pro and Una (a3) deleted her account, both before the dump: no phone.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000183a2'),
  ('00000000-0000-0000-0000-0000000183a3');
insert into identity.users (id, deleted_at) values
  ('00000000-0000-0000-0000-0000000183a2', '2026-11-02 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000183a3', '2026-11-03 10:00:00+00');
-- Zoe (b2) is in no business yet; the restore test deletes her account on the source after the dump.
insert into identity.users (id, phone, name, username) values
  ('00000000-0000-0000-0000-0000000183b2', '+15550018312', 'Zoe Zed', 'zoe.b357');
insert into identity.user_logins (user_id, email, password_hash) values
  ('00000000-0000-0000-0000-0000000183b2', 'zoe-b357@example.com', '$argon2id$v=19$m=19456,t=2,p=1$zoe');
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000183a0', '+15550018300', 'Olive'),
  ('00000000-0000-0000-0000-0000000183a1', '+15550018301', 'Ann'),
  ('00000000-0000-0000-0000-0000000183b0', '+15550018310', 'Bob'),
  ('00000000-0000-0000-0000-0000000183b1', '+15550018311', 'Dan');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000001830a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000001830b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000183ad', '00000000-0000-0000-0000-00000001830a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000183ae', '00000000-0000-0000-0000-00000001830a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000183bd', '00000000-0000-0000-0000-00000001830b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000183be', '00000000-0000-0000-0000-00000001830b', 'technician', 'Technician');
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-0000000183a0', '00000000-0000-0000-0000-0000000183ad', null),
  ('00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-0000000183a1', '00000000-0000-0000-0000-0000000183ae', 30),
  ('00000000-0000-0000-0000-00000001830b', '00000000-0000-0000-0000-0000000183b0', '00000000-0000-0000-0000-0000000183bd', null),
  ('00000000-0000-0000-0000-00000001830b', '00000000-0000-0000-0000-0000000183b1', '00000000-0000-0000-0000-0000000183be', null);
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active, created_at, deleted_at) values
  ('00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-0000000183a2', '00000000-0000-0000-0000-0000000183ae', 30,
   false, '2026-10-01 10:00:00+00', '2026-11-02 10:00:00+00');
insert into identity.erased_members (business_id, user_id, erased_at) values
  ('00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-0000000183a2', '2026-11-02 10:00:00+00');
-- Dynamic so the seed loads before the list exists; the restore tests that need Una fail then.
do $$
begin
  if to_regclass('identity.deleted_accounts') is not null then
    execute $q$insert into identity.deleted_accounts (user_id, deleted_at)
               values ('00000000-0000-0000-0000-0000000183a3', '2026-11-03 10:00:00+00')$q$;
  end if;
end
$$;
-- Wes (b3) is the only owner of Wes Keys; the restore test deletes his account on the source after
-- the dump, which closes it. Old Locks closed before the dump.
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000183b3', '+15550018313', 'Wes Wye');
insert into identity.businesses (id, name, time_zone, default_tech_percent, deleted_at) values
  ('00000000-0000-0000-0000-00000001830c', 'Wes Keys', 'America/Denver', 30, null),
  ('00000000-0000-0000-0000-00000001830d', 'Old Locks', 'America/Denver', 30, '2026-11-04 10:00:00+00');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000183cd', '00000000-0000-0000-0000-00000001830c', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key) values
  ('00000000-0000-0000-0000-00000001830c', '00000000-0000-0000-0000-0000000183cd', 'business.manage');
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000001830c', '00000000-0000-0000-0000-0000000183b3', '00000000-0000-0000-0000-0000000183cd');
-- Dynamic like Una's row above.
do $$
begin
  if to_regclass('identity.closed_businesses') is not null then
    execute $q$insert into identity.closed_businesses (business_id, closed_at)
               values ('00000000-0000-0000-0000-00000001830d', '2026-11-04 10:00:00+00')$q$;
  end if;
end
$$;
-- Kai (a4) is a tech in Key Pro and Bob Locks, Lou (a5) only in Key Pro (B412). After the dump, in a
-- copy of the source, Kai leaves Bob Locks and Lou joins it, then Key Pro erases both.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000183a4', '+15550018304', now()),
  ('00000000-0000-0000-0000-0000000183a5', '+15550018305', now());
insert into identity.users (id, phone, name, username) values
  ('00000000-0000-0000-0000-0000000183a4', '+15550018304', 'Kai Kay', 'kai.b412'),
  ('00000000-0000-0000-0000-0000000183a5', '+15550018305', 'Lou Ell', 'lou.b412');
insert into identity.user_logins (user_id, email, password_hash) values
  ('00000000-0000-0000-0000-0000000183a4', 'kai-b412@example.com', '$argon2id$v=19$m=19456,t=2,p=1$kai'),
  ('00000000-0000-0000-0000-0000000183a5', 'lou-b412@example.com', '$argon2id$v=19$m=19456,t=2,p=1$lou');
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-0000000183a4', '00000000-0000-0000-0000-0000000183ae'),
  ('00000000-0000-0000-0000-00000001830b', '00000000-0000-0000-0000-0000000183a4', '00000000-0000-0000-0000-0000000183be'),
  ('00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-0000000183a5', '00000000-0000-0000-0000-0000000183ae');
-- Otis (a9) is an outside tech of Key Pro (B652): a name and phone, no login. The restore test removes
-- him after the dump. Dynamic like Una's row above.
do $$
begin
  if to_regclass('identity.outside_techs') is not null then
    execute $q$insert into identity.users (id, has_login) values
                 ('00000000-0000-0000-0000-0000000183a9', false)$q$;
    execute $q$insert into identity.outside_techs (business_id, user_id, name, phone, tech_percent) values
                 ('00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-0000000183a9', 'Otis Reed', '+15550018309', 45)$q$;
  end if;
end
$$;
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000183e1', '00000000-0000-0000-0000-00000001830a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000183e2', '00000000-0000-0000-0000-00000001830b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000183f1', '00000000-0000-0000-0000-00000001830a', '+15551118300', 'Carla', '1 Main St', 3),
  ('00000000-0000-0000-0000-0000000183f2', '00000000-0000-0000-0000-00000001830b', '+15551118310', null, '9 Elm St', 1);
-- Eli (f3) was erased: no personal data, his job's address is `erased`, and he is on the list.
-- Gina (f4) still has her data; the restore test erases her on the source after the dump.
insert into customers.customers (id, business_id, phone, name, email, last_address, job_count, deleted_at) values
  ('00000000-0000-0000-0000-0000000183f3', '00000000-0000-0000-0000-00000001830a', null, null, null, null, 1, '2026-11-01 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000183f4', '00000000-0000-0000-0000-00000001830a', '+15551118304', 'Gina Hart', 'gina@example.com', '4 Oak St', 1, null);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000183' || n)::uuid, '00000000-0000-0000-0000-00000001830a',
         '00000000-0000-0000-0000-0000000183f1', '00000000-0000-0000-0000-0000000183e1', '1 Main St',
         '00000000-0000-0000-0000-0000000183a0'
    from unnest(array['c1', 'c2', 'c3']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000183c9', '00000000-0000-0000-0000-00000001830b', '00000000-0000-0000-0000-0000000183f2',
   '00000000-0000-0000-0000-0000000183e2', '9 Elm St', '00000000-0000-0000-0000-0000000183b0');

insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields, created_by,
                       status, closed_at, closed_by, cancel_reason) values
  ('00000000-0000-0000-0000-0000000183c4', '00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-0000000183f3',
   '00000000-0000-0000-0000-0000000183e1', 'erased', null, '{}', '00000000-0000-0000-0000-0000000183a0',
   'canceled', '2026-10-30 10:00:00+00', '00000000-0000-0000-0000-0000000183a0', null),
  ('00000000-0000-0000-0000-0000000183c5', '00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-0000000183f4',
   '00000000-0000-0000-0000-0000000183e1', '4 Oak St', 'Gina gate 7788', '{"plate": "7GINA44"}', '00000000-0000-0000-0000-0000000183a0',
   'canceled', '2026-12-01 10:00:00+00', '00000000-0000-0000-0000-0000000183a0', 'Gina Hart moved away');
insert into platform.erased_customers (business_id, customer_id, erased_at) values
  ('00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-0000000183f3', '2026-11-01 10:00:00+00');

-- Key Pro: Ann earned on three jobs; the first two are settled. Bob Locks: Dan on one job.
insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents) values
  ('00000000-0000-0000-0000-0000000183d1', '00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-0000000183a1', '00000000-0000-0000-0000-0000000183c1', 'job', 4500),
  ('00000000-0000-0000-0000-0000000183d2', '00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-0000000183a1', '00000000-0000-0000-0000-0000000183c2', 'job', -1200),
  ('00000000-0000-0000-0000-0000000183d3', '00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-0000000183a1', '00000000-0000-0000-0000-0000000183c3', 'job', 3000),
  ('00000000-0000-0000-0000-0000000183d9', '00000000-0000-0000-0000-00000001830b', '00000000-0000-0000-0000-0000000183b1', '00000000-0000-0000-0000-0000000183c9', 'job', 7700);
insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count, closed_by) values
  ('00000000-0000-0000-0000-000000018351', '00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-0000000183a1', 3300, 2,
   '00000000-0000-0000-0000-0000000183a0');
insert into ledger.settlement_entries (business_id, settlement_id, entry_id) values
  ('00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-000000018351', '00000000-0000-0000-0000-0000000183d1'),
  ('00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-000000018351', '00000000-0000-0000-0000-0000000183d2');
