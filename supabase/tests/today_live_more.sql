-- B420 acceptance: Today refreshes live on offers, team and business settings.
-- Spec: agent-os/specs/2026-12-22-2109-today-live-more ("Locks" with two connections is in
-- apps/api/src/modules/dispatch/adapters/http/dispatch.routes.db.test.ts).
-- "Signals" means: jobs.board_changes is cleared, the write runs, and only that business's row is
-- back. Each check also reads the write's own result, so a write that did nothing can't pass.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);
-- Signals run at commit (B420); this test is one transaction, so they run at once here.
set constraints all immediate;

-- Olive owns Key Pro (A); Ann and Dan are its techs. Jo has an invite. Bob owns Bob Locks (B).
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000b42000' || s)::uuid
$$;
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(s), '+155504200' || n, now()
    from (values ('a0', 10), ('a1', 11), ('a2', 12), ('a3', 13), ('b0', 20)) p(s, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(s), '+155504200' || n, name
    from (values ('a0', 10, 'Olive'), ('a1', 11, 'Ann'), ('a2', 12, 'Dan'), ('a3', 13, 'Jo'),
                 ('b0', 20, 'Bob')) p(s, n, name);
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('0a'), 'Key Pro', 'America/New_York', 40),
  (pg_temp.id('0b'), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad'), pg_temp.id('0a'), 'owner', 'Owner'),
  (pg_temp.id('ae'), pg_temp.id('0a'), 'technician', 'Technician'),
  (pg_temp.id('af'), pg_temp.id('0a'), 'helper', 'Helper'),
  (pg_temp.id('bd'), pg_temp.id('0b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('0a'), pg_temp.id('ad'), key from identity.permissions
  union all
  select pg_temp.id('0b'), pg_temp.id('bd'), key from identity.permissions
  union all
  select pg_temp.id('0a'), pg_temp.id('ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  (pg_temp.id('0a'), pg_temp.id('a0'), pg_temp.id('ad'), null),
  (pg_temp.id('0a'), pg_temp.id('a1'), pg_temp.id('ae'), 30),
  (pg_temp.id('0a'), pg_temp.id('a2'), pg_temp.id('ae'), 30),
  (pg_temp.id('0b'), pg_temp.id('b0'), pg_temp.id('bd'), null);
insert into identity.invites (business_id, phone, name, tech_percent, token_hash, invited_by, expires_at)
  values (pg_temp.id('0a'), '+15550420013', 'Jo', 30, sha256('b420-jo'), pg_temp.id('a0'), now() + interval '1 day');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e1'), pg_temp.id('0a'), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name) values
  (pg_temp.id('f1'), pg_temp.id('0a'), '+15551420000', 'Carla');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select pg_temp.id(n), pg_temp.id('0a'), pg_temp.id('f1'), pg_temp.id('e1'), '1 Main St', pg_temp.id('a0')
    from unnest(array['c1', 'c2']) n;

grant usage on schema extensions to jovi_api;

-- Runs as one person: through the API (jovi_api), or reading like Realtime does (authenticated).
create function pg_temp.act_as(person text, db_role text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute format('set local role %I', db_role);
end
$$;
create function pg_temp.as_db_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end
$$;

-- The names of the businesses that signalled since the last clear.
create function pg_temp.clear_signals() returns void language sql security definer as $$
  delete from jobs.board_changes
$$;
create function pg_temp.signals() returns text language sql security definer as $$
  select coalesce(string_agg(b.name, ', ' order by b.name), 'none')
    from jobs.board_changes c join identity.businesses b on b.id = c.business_id
$$;

-- One write by one person since a clear, as [its own answer, who signalled].
create function pg_temp.after(person text, write text) returns text[] language plpgsql as $$
declare
  answer text;
begin
  perform pg_temp.clear_signals();
  perform pg_temp.act_as(person, 'jovi_api');
  execute write into answer;
  perform pg_temp.as_db_owner();
  return array[answer, pg_temp.signals()];
end
$$;
-- The same for a write made by hand, as the database owner: [rows changed, who signalled].
create function pg_temp.after_by_hand(write text) returns text[] language plpgsql as $$
declare
  changed integer;
begin
  perform pg_temp.clear_signals();
  execute write;
  get diagnostics changed = row_count;
  return array[changed::text, pg_temp.signals()];
end
$$;

-- Reads what a write saved. A function, so it also sees a write made earlier in the same select.
create function pg_temp.saved(query text) returns text[] language plpgsql as $$
declare
  found_values text[];
begin
  execute query into found_values;
  return found_values;
end
$$;

-- The calls the API makes.
create function pg_temp.send(job text, variadic techs text[]) returns text language sql as $$
  select dispatch.send_offers(pg_temp.id('0a'), pg_temp.id(job),
                              array(select pg_temp.id(t) from unnest(techs) t), null) ->> 'outcome'
$$;
create function pg_temp.pass(job text) returns text language sql as $$
  select dispatch.decline_offer(pg_temp.id('0a'), pg_temp.id(job)) ->> 'outcome'
$$;
create function pg_temp.turn(member text, turned_on boolean) returns text language sql as $$
  select case when turned_on then identity.enable_member(pg_temp.id('0a'), pg_temp.id(member))
              else identity.disable_member(pg_temp.id('0a'), pg_temp.id(member)) end ->> 'outcome'
$$;
create function pg_temp.save_details(new_name text default null, new_phone text default null,
  new_time_zone text default null, new_address jsonb default null, new_day smallint default null)
returns text language sql as $$
  select identity.update_business(pg_temp.id('0a'), new_name, new_phone, false, new_time_zone, new_address,
                                  false, null, false, new_day) ->> 'outcome'
$$;

-- Offers. c1 is offered to Ann from here on.

select pg_temp.act_as('a0', 'jovi_api');
select pg_temp.send('c1', 'a1');
select pg_temp.as_db_owner();

select is(
  pg_temp.after('a0', $$select pg_temp.send('c1', 'a2')$$),
  array['sent', 'Key Pro'],
  'Given a job offered to one tech, when the owner sends it to a second tech, then the business signals'
);

select is(
  pg_temp.after('a1', $$select pg_temp.pass('c1')$$),
  array['declined', 'Key Pro'],
  'Given an open offer, when the tech passes, then the business signals'
);

-- Older than the 1 minute wait between two sendings (B309), so the send really writes the row.
update dispatch.job_offers set sent_at = now() - interval '5 minutes' where tech_id = pg_temp.id('a2');
select is(
  pg_temp.after('a0', $$select pg_temp.send('c1', 'a2')$$)
    || pg_temp.saved($$select array[(sent_at > now() - interval '1 minute')::text] from dispatch.job_offers where tech_id = pg_temp.id('a2')$$),
  array['sent', 'none', 'true'],
  'Given an open offer, when the owner sends it to the same tech again, then nothing signals'
);

select is(
  pg_temp.after_by_hand($$delete from dispatch.job_offers where tech_id = pg_temp.id('a2') and answer is null$$),
  array['1', 'Key Pro'],
  'Given an open offer, when it is hard deleted, then its business signals'
);

-- Team

select is(
  pg_temp.after('a3', $$select identity.join_invite(sha256('b420-jo')) ->> 'outcome'$$),
  array['joined', 'Key Pro'],
  'Given an invite, when the person joins, then the business signals'
);

select is(
  pg_temp.after('a0', $$select pg_temp.turn('a3', false)$$),
  array['disabled', 'Key Pro'],
  'Given a tech with no jobs or offers, when the owner turns them off, then the business signals'
);

select is(
  pg_temp.after('a0', $$select pg_temp.turn('a3', false)$$),
  array['disabled', 'none'],
  'Given a tech who is off, when the owner turns them off again, then nothing signals'
);

select is(
  pg_temp.after('a0', $$select pg_temp.turn('a3', true)$$),
  array['enabled', 'Key Pro'],
  'Given a tech who is off, when the owner turns them on, then the business signals'
);

select is(
  pg_temp.after('a0', $$select identity.set_member_percent(pg_temp.id('0a'), pg_temp.id('a3'), 55::smallint, false) #>> '{member,tech_percent}'$$),
  array['55', 'none'],
  'Given a tech, when only their percent changes, then nothing signals'
);

select is(
  pg_temp.after_by_hand($$update identity.memberships set role_id = pg_temp.id('af') where user_id = pg_temp.id('a3')$$),
  array['1', 'Key Pro'],
  'Given a tech, when their role changes, then the business signals'
);

select is(
  pg_temp.after('a3', $$select identity.leave_business(pg_temp.id('0a')) ->> 'outcome'$$),
  array['left', 'Key Pro'],
  'Given a tech with no jobs or offers, when they leave, then the business signals'
);

select is(
  pg_temp.after_by_hand($$delete from identity.memberships where user_id = pg_temp.id('a3')$$),
  array['1', 'Key Pro'],
  'Given a membership, when it is hard deleted, then its business signals'
);

-- Business settings

select is(
  pg_temp.after('a0', $$select pg_temp.save_details(new_time_zone => 'America/Denver')$$)
    || pg_temp.saved($$select array[time_zone] from identity.businesses where id = pg_temp.id('0a')$$),
  array['updated', 'Key Pro', 'America/Denver'],
  'Given a business, when the owner changes its time zone, then it signals'
);

select is(
  pg_temp.after('a0', $$select pg_temp.save_details(new_day => 1::smallint)$$)
    || pg_temp.saved($$select array[settle_up_weekday::text] from identity.businesses where id = pg_temp.id('0a')$$),
  array['updated', 'Key Pro', '1'],
  'Given a business, when the owner changes its settle-up day, then it signals'
);

select is(
  pg_temp.after('a0', $$select pg_temp.save_details(new_name => 'Key Pros', new_phone => '+15550420099',
    new_address => '{"street": "1 Main St", "city": "Austin", "region": "TX", "postal_code": "78701", "country": "US"}')$$)
    || pg_temp.saved($$select array[name, phone, address_city] from identity.businesses where id = pg_temp.id('0a')$$),
  array['updated', 'none', 'Key Pros', '+15550420099', 'Austin'],
  'Given a business, when the owner changes its name, phone and address, then nothing signals'
);
update identity.businesses set name = 'Key Pro' where id = pg_temp.id('0a');

select is(
  pg_temp.after('a0', $$select identity.set_business_split(pg_temp.id('0a'), 45::smallint) #>> '{split,default_tech_percent}'$$),
  array['45', 'none'],
  'Given a business, when the owner changes its default percent, then nothing signals'
);

-- Permissions: a pass by Ann, Dan turned off and a new time zone are the only writes since the clear.

select pg_temp.act_as('a0', 'jovi_api');
select pg_temp.send('c2', 'a1');
select pg_temp.clear_signals();
select pg_temp.act_as('a1', 'jovi_api');
select pg_temp.pass('c2');
select pg_temp.act_as('a0', 'jovi_api');
select pg_temp.turn('a2', false);
select pg_temp.save_details(new_time_zone => 'America/Chicago');

create function pg_temp.rows_seen() returns text language sql as $$
  select coalesce(string_agg(c.business_id::text, ', '), 'none') from jobs.board_changes c
$$;
select pg_temp.act_as('a0', 'authenticated');
create temp table seen_by_olive as select pg_temp.rows_seen() as seen;
select pg_temp.act_as('b0', 'authenticated');
create temp table seen_by_bob as select pg_temp.rows_seen() as seen;
select pg_temp.act_as('a1', 'authenticated');
create temp table seen_by_ann as select pg_temp.rows_seen() as seen;
select pg_temp.as_db_owner();

select is(
  array[(select seen from seen_by_olive), (select seen from seen_by_bob)],
  array[pg_temp.id('0a')::text, 'none'],
  'Given a pass, a turn off and a new time zone in business A, when the owner of A reads `jobs.board_changes`, then they see A''s row, and the owner of B sees none of it'
);

-- The first value proves there is a row to hide.
select is(
  array[pg_temp.signals(), (select seen from seen_by_ann)],
  array['Key Pro', 'none'],
  'Given the same, when a tech of A reads it, then they see no row'
);

-- Mia may see all jobs, then leaves. The first value proves she could read the row before.
insert into auth.users (id, phone, phone_confirmed_at)
  values (pg_temp.id('a4'), '+15550420014', now());
insert into identity.users (id, phone, name) values (pg_temp.id('a4'), '+15550420014', 'Mia');
insert into identity.memberships (business_id, user_id, role_id)
  values (pg_temp.id('0a'), pg_temp.id('a4'), pg_temp.id('ad'));
select pg_temp.act_as('a4', 'authenticated');
create temp table seen_by_mia as select pg_temp.rows_seen() as seen;
select pg_temp.as_db_owner();
update identity.memberships set deleted_at = now() where user_id = pg_temp.id('a4');
select pg_temp.act_as('a4', 'authenticated');
create temp table seen_by_mia_after as select pg_temp.rows_seen() as seen;
select pg_temp.as_db_owner();

select is(
  array[(select seen from seen_by_mia), pg_temp.signals(), (select seen from seen_by_mia_after)],
  array[pg_temp.id('0a')::text, 'Key Pro', 'none'],
  'Given a person with `job.view_all` who was removed from A, when they read `jobs.board_changes`, then they see no row'
);

-- By name, so a missing function is a failed test and not a crash.
select is(
  (select array_agg(r || ' ' || has_function_privilege(r, p.oid, 'execute') order by r)
     from pg_proc p, unnest(array['anon', 'authenticated', 'jovi_api']) r
    where p.pronamespace = 'jobs'::regnamespace and p.proname = 'signal_business_change'),
  array['anon false', 'authenticated false', 'jovi_api false'],
  'Given a signed-in person, when they ask to run `jobs.signal_business_change()`, then they may not'
);

-- A business deleted by hand with its team. As at a commit: the signals wait until the end.
insert into identity.businesses (id, name, time_zone) values (pg_temp.id('0c'), 'Gone Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name)
  values (pg_temp.id('cd'), pg_temp.id('0c'), 'owner', 'Owner');
insert into identity.memberships (business_id, user_id, role_id)
  values (pg_temp.id('0c'), pg_temp.id('b0'), pg_temp.id('cd'));
set constraints all deferred;
update identity.businesses set time_zone = 'America/Denver' where id = pg_temp.id('0c');
delete from identity.memberships where business_id = pg_temp.id('0c');
delete from identity.roles where business_id = pg_temp.id('0c');
delete from billing.business_plans where business_id = pg_temp.id('0c');
delete from identity.businesses where id = pg_temp.id('0c');
select lives_ok(
  'set constraints all immediate',
  'Given a business, when it is hard deleted with its memberships in one transaction, then the delete is saved'
);

-- Locks: at commit, so the signal row is the last lock a transaction takes.

select is(
  (select array_agg(distinct format('%s %s', t.tgrelid::regclass, case when t.tgdeferrable and t.tginitdeferred then 'at commit' else 'at once' end))
     from pg_trigger t
     join pg_proc p on p.oid = t.tgfoid and p.pronamespace = 'jobs'::regnamespace
    where p.proname in ('signal_board_change', 'signal_business_change')),
  array['dispatch.availability at commit', 'dispatch.job_offers at commit', 'identity.businesses at commit',
        'identity.memberships at commit', 'jobs.jobs at commit', 'ledger.fix_requests at commit',
        'ledger.settlements at commit'],
  'Given the migrations ran, when every trigger that signals is read, then each one runs at commit'
);

select * from finish();
rollback;
