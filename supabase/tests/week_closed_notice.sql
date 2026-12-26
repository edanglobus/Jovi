-- B646 acceptance: closing a tech's week tells the tech with one week_closed notice.
-- Spec: agent-os/specs/2026-12-26-0840-week-closed-notice
-- The API calls ledger.close_settlement as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b646 ' || name)::uuid $$;

-- Business a: Olive (owner, also takes jobs) and its techs Ann, Cal, Off (switch off), Quiet (in quiet
-- hours), Left (turned off since) and Nolog (an outside tech, no login). b: Bob's, Ann is a tech there too.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(p), '+1555646000' || n, now()
    from unnest(array['olive', 'ann', 'cal', 'off', 'quiet', 'left', 'bob']) with ordinality x(p, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(p), '+1555646000' || n, initcap(p)
    from unnest(array['olive', 'ann', 'cal', 'off', 'quiet', 'left', 'bob']) with ordinality x(p, n);
insert into identity.users (id, has_login) values (pg_temp.id('nolog'), false);
insert into identity.businesses (id, name, time_zone, default_tech_percent)
  select pg_temp.id(b), b, 'America/New_York', 40 from unnest(array['a', 'b']) b;
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id(b || r), pg_temp.id(b), r, r from unnest(array['a', 'b']) b, unnest(array['owner', 'technician']) r;
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(b || 'owner'), key from identity.permissions, unnest(array['a', 'b']) b
  union all
  select pg_temp.id(b), pg_temp.id(b || 'technician'), k
    from unnest(array['a', 'b']) b, unnest(array['job.accept', 'job.close', 'balance.view_own']) k;

-- No triggers and no foreign keys while the fixtures are written: money needs no real job here.
set local session_replication_role = replica;
insert into identity.memberships (business_id, user_id, role_id, active)
  select pg_temp.id(b), pg_temp.id(p), pg_temp.id(b || r), active
    from (values ('a', 'olive', 'owner', true), ('a', 'ann', 'technician', true), ('a', 'cal', 'technician', true),
                 ('a', 'off', 'technician', true), ('a', 'quiet', 'technician', true),
                 ('a', 'left', 'technician', false), ('a', 'nolog', 'technician', true),
                 ('b', 'bob', 'owner', true), ('b', 'ann', 'technician', true)) x(b, p, r, active);
set local session_replication_role = origin;
insert into messaging.settings (business_id, user_id, category, enabled) values
  (pg_temp.id('a'), pg_temp.id('off'), 'week_closed', false),
  -- Off in b alone says nothing about a.
  (pg_temp.id('b'), pg_temp.id('ann'), 'week_closed', false);
insert into messaging.quiet_hours (business_id, user_id, starts, ends)
  select pg_temp.id('a'), pg_temp.id('quiet'), t - interval '90 minutes', t + interval '450 minutes'
    from (select date_trunc('minute', now() at time zone 'America/New_York')::time) x(t);

grant usage on schema extensions to jovi_api;

create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end
$$;

-- Adds an open entry of $10 for the tech.
create function pg_temp.earn(b text, tech text) returns void language plpgsql as $$
begin
  perform set_config('session_replication_role', 'replica', true);
  insert into ledger.entries (business_id, tech_id, job_id, kind, cents)
  values (pg_temp.id(b), pg_temp.id(tech), gen_random_uuid(), 'job', 1000);
  perform set_config('session_replication_role', 'origin', true);
end
$$;

-- Closes the week as this person, like the API does; answers the outcome or 'error <sqlstate>'.
create function pg_temp.close_week(b text, tech text, person text, seen bigint default null) returns text
language plpgsql as $$
declare
  answer text;
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  begin
    answer := ledger.close_settlement(pg_temp.id(b), pg_temp.id(tech), seen) ->> 'outcome';
  exception when others then
    answer := 'error ' || sqlstate;
  end;
  perform pg_temp.as_owner();
  return answer;
end
$$;

-- "a ann, b ann": whose week_closed notices there are.
create function pg_temp.notices(tech text default null) returns text language sql as $$
  select coalesce(string_agg(b.name || ' ' || coalesce(u.name, 'no name'), ', ' order by b.name, u.name), 'none')
    from messaging.notifications n
    join identity.businesses b on b.id = n.business_id
    join identity.users u on u.id = n.user_id
   where n.category = 'week_closed' and (tech is null or n.user_id = pg_temp.id(tech))
$$;
create function pg_temp.pushes(tech text) returns integer language sql as $$
  select count(*)::integer from platform.outbox o
   where o.name = 'NotificationSaved' and o.payload ->> 'category' = 'week_closed'
     and o.payload ->> 'userId' = pg_temp.id(tech)::text
$$;
create function pg_temp.settled(tech text) returns integer language sql as $$
  select count(*)::integer from ledger.settlements s where s.tech_id = pg_temp.id(tech)
$$;

-- How many week_closed this person reads, with the row rules on.
create function pg_temp.reads(person text) returns integer language plpgsql as $$
declare
  answer integer;
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into answer from messaging.notifications n where n.category = 'week_closed';
  perform pg_temp.as_owner();
  return answer;
end
$$;

-- Refused closes come first: nothing is written yet.

select pg_temp.earn('a', 'ann');
select results_eq(
  $$values (pg_temp.close_week('a', 'cal', 'olive'), pg_temp.close_week('a', 'ann', 'olive', 5), pg_temp.notices())$$,
  $$values ('nothing_to_settle', 'balance_changed', 'none')$$,
  'Given a close refused as `nothing_to_settle` or `balance_changed`, when it answers, then no `week_closed` is written'
);
select results_eq(
  $$values (pg_temp.close_week('a', 'ann', 'cal'), pg_temp.settled('ann'), pg_temp.notices())$$,
  $$values ('error 42501', 0, 'none')$$,
  'Given a caller without `settlement.manage`, when they try to close a week, then it is refused and no `week_closed` is written'
);

select results_eq(
  $$values (pg_temp.close_week('a', 'ann', 'olive', 1000), pg_temp.settled('ann'), pg_temp.notices())$$,
  $$values ('closed', 1, 'a Ann')$$,
  'Given a tech with open entries, also a tech of business B, when A''s owner closes their week, then the tech gets one `week_closed` of A, and nobody else gets one'
);
select is(
  (select array_agg(n.job_id) from messaging.notifications n where n.category = 'week_closed'),
  array[null]::uuid[],
  'Given that notice, when it is read, then it has no job'
);
select is(
  (select coalesce(jsonb_agg(jsonb_build_object('business', o.business_id, 'payload', o.payload)), '"no outbox row"')
     from platform.outbox o where o.payload ->> 'category' = 'week_closed'),
  (select jsonb_agg(jsonb_build_object('business', pg_temp.id('a'), 'payload',
            jsonb_build_object('notificationId', n.id, 'userId', pg_temp.id('ann'), 'jobId', null,
                               'category', 'week_closed')))
     from messaging.notifications n where n.category = 'week_closed'),
  'Given that notice, when it is saved, then one `NotificationSaved` outbox row has its id, the tech, no job and the category'
);
select results_eq(
  $$values (pg_temp.reads('ann'), pg_temp.reads('cal'), pg_temp.reads('bob'))$$,
  $$values (1, 0, 0)$$,
  'Given another tech of A, or the owner of B, when they read their center, then they don''t see that notice'
);

select pg_temp.earn('a', 'ann');
select results_eq(
  $$values (pg_temp.close_week('a', 'ann', 'olive'), pg_temp.settled('ann'), pg_temp.notices('ann'), pg_temp.pushes('ann'))$$,
  $$values ('closed', 2, 'a Ann, a Ann', 2)$$,
  'Given a week closed before, when new entries come and it is closed again, then the tech gets a second `week_closed`'
);

select pg_temp.earn('a', 'off');
select results_eq(
  $$values (pg_temp.close_week('a', 'off', 'olive'), pg_temp.settled('off'), pg_temp.notices('off'), pg_temp.pushes('off'))$$,
  $$values ('closed', 1, 'none', 0)$$,
  'Given a tech who turned `week_closed` off in that business, when their week is closed, then the settlement is written and there is no notice and no push'
);

select pg_temp.earn('a', 'quiet');
select results_eq(
  $$values (pg_temp.close_week('a', 'quiet', 'olive'), pg_temp.notices('quiet'), pg_temp.pushes('quiet'))$$,
  $$values ('closed', 'a Quiet', 0)$$,
  'Given a tech inside quiet hours, when their week is closed, then the center row is written and no outbox row'
);

select pg_temp.earn('a', 'olive');
select results_eq(
  $$values (pg_temp.close_week('a', 'olive', 'olive'), pg_temp.settled('olive'), pg_temp.notices('olive'))$$,
  $$values ('closed', 1, 'none')$$,
  'Given an owner who also takes jobs, when they close their own week, then they get no `week_closed`'
);

select pg_temp.earn('a', 'left'), pg_temp.earn('a', 'nolog');
select results_eq(
  $$values (pg_temp.close_week('a', 'left', 'olive'), pg_temp.close_week('a', 'nolog', 'olive'),
            pg_temp.settled('left') + pg_temp.settled('nolog'), pg_temp.notices('left'), pg_temp.notices('nolog'))$$,
  $$values ('closed', 'closed', 2, 'none', 'none')$$,
  'Given a tech who left the business, or one with no login, when their week is closed, then the settlement is written and there is no notice'
);

-- The doors

select results_eq(
  $$select to_regprocedure('messaging.notify_week_closed(uuid,uuid)') is not null,
           (select string_agg(coalesce(r.rolname, 'public'), ', ') from pg_proc p
             cross join aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
              left join pg_roles r on r.oid = a.grantee
             where p.oid = to_regprocedure('messaging.notify_week_closed(uuid,uuid)') and a.grantee <> p.proowner),
           has_function_privilege('jovi_api', 'ledger.close_settlement(uuid,uuid,bigint)', 'EXECUTE')$$,
  $$values (true, null::text, true)$$,
  'Given `messaging.notify_week_closed`, when its grants are checked, then no role can run it; `jovi_api` can still run `ledger.close_settlement`'
);

select * from finish();
rollback;
