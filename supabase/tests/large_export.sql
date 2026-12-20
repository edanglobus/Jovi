-- B173 acceptance, database side: large job-list exports on the queue. analytics.exports keeps
-- one row per export; analytics.start_jobs_export saves it and adds one 'analytics.export_jobs'
-- queue item ({exportId} only); the handler reads it with analytics.export_to_build and ends it
-- with analytics.finish_export (ready, filters cleared, one export_ready notice) or
-- analytics.fail_export; analytics.read_export answers only the requester's own row;
-- analytics.may_read_export guards the `exports` bucket for Storage RLS.
-- Spec: agent-os/specs/2026-12-20-1910-large-export-queue
-- Every statement that touches a new object goes through a guarded helper, so one red line does
-- not stop the rest of the plan.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000173' || tag)::uuid
$$;
create function pg_temp.path(business text, export text) returns text language sql immutable as $$
  select pg_temp.id(business) || '/' || pg_temp.id(export) || '.xlsx'
$$;

-- Fixtures, as the database owner. Business A (00a, New York): Olive (a00) and Dina (a01) own
-- it, Quinn (a03) owns it and is in quiet hours now, Mike (a02) is a tech, Lou (a04) is a
-- manager whose role loses export.run later. Business B (00b): Bob (b00) owns it.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '15550173000', now()),
  (pg_temp.id('a01'), '15550173001', now()),
  (pg_temp.id('a02'), '15550173002', now()),
  (pg_temp.id('a03'), '15550173003', now()),
  (pg_temp.id('a04'), '15550173004', now()),
  (pg_temp.id('b00'), '15550173010', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550173000', 'Olive'),
  (pg_temp.id('a01'), '+15550173001', 'Dina'),
  (pg_temp.id('a02'), '+15550173002', 'Mike'),
  (pg_temp.id('a03'), '+15550173003', 'Quinn'),
  (pg_temp.id('a04'), '+15550173004', 'Lou'),
  (pg_temp.id('b00'), '+15550173010', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.id('00a'), 'Key Pro', 'America/New_York'),
  (pg_temp.id('00b'), 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner'),
  (pg_temp.id('ae0'), pg_temp.id('00a'), 'technician', 'Technician'),
  (pg_temp.id('af0'), pg_temp.id('00a'), 'manager', 'Manager'),
  (pg_temp.id('bd0'), pg_temp.id('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('00a'), pg_temp.id('ad0'), key from identity.permissions
  union all
  select pg_temp.id('00a'), pg_temp.id('af0'), key from identity.permissions
  union all
  select pg_temp.id('00b'), pg_temp.id('bd0'), key from identity.permissions
  union all
  select pg_temp.id('00a'), pg_temp.id('ae0'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0'), null, true),
  (pg_temp.id('00a'), pg_temp.id('a01'), pg_temp.id('ad0'), null, true),
  (pg_temp.id('00a'), pg_temp.id('a02'), pg_temp.id('ae0'), 40, true),
  (pg_temp.id('00a'), pg_temp.id('a03'), pg_temp.id('ad0'), null, true),
  (pg_temp.id('00a'), pg_temp.id('a04'), pg_temp.id('af0'), null, true),
  (pg_temp.id('00b'), pg_temp.id('b00'), pg_temp.id('bd0'), null, true);
insert into messaging.quiet_hours (business_id, user_id, starts, ends) values
  (pg_temp.id('00a'), pg_temp.id('a03'),
   ((now() at time zone 'America/New_York') - interval '1 hour')::time,
   ((now() at time zone 'America/New_York') + interval '1 hour')::time);

grant usage on schema extensions to jovi_api, authenticated, anon, service_role;

-- A statement's jsonb answer as the API role, signed in as `person` (null: the queue worker, no
-- caller), or its SQLSTATE when it fails (a missing function too).
create function pg_temp.api(person uuid, statement text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  perform set_config('request.jwt.claims',
    case when person is null then ''
         else json_build_object('sub', person, 'role', 'authenticated')::text end, true);
  execute 'set local role jovi_api';
  execute statement into result;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return result;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;

create function pg_temp.start(person text, export text, business text, filters jsonb,
                              jobs int default 3000) returns jsonb language sql as $$
  select pg_temp.api(pg_temp.id(person),
    format('select analytics.start_jobs_export(%L, %L, %L::jsonb, %s)',
           pg_temp.id(business), pg_temp.id(export), filters, jobs))
$$;
create function pg_temp.to_build(business text, export text) returns jsonb language sql as $$
  select pg_temp.api(null, format('select analytics.export_to_build(%L, %L)',
                                  pg_temp.id(business), pg_temp.id(export)))
$$;
create function pg_temp.finish(business text, export text, size int default 12345)
returns jsonb language sql as $$
  select pg_temp.api(null, format('select analytics.finish_export(%L, %L, %s)',
                                  pg_temp.id(business), pg_temp.id(export), size))
$$;
create function pg_temp.fail(business text, export text) returns jsonb language sql as $$
  select pg_temp.api(null, format('select analytics.fail_export(%L, %L)',
                                  pg_temp.id(business), pg_temp.id(export)))
$$;
create function pg_temp.read(person text, business text, export text) returns jsonb language sql as $$
  select pg_temp.api(pg_temp.id(person), format('select analytics.read_export(%L, %L)',
                                                pg_temp.id(business), pg_temp.id(export)))
$$;

-- One export row as the database owner; null while the table is missing.
create function pg_temp.row_of(export text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  execute 'select to_jsonb(e) from analytics.exports e where e.id = $1' into result
    using pg_temp.id(export);
  return result;
exception when undefined_table then
  return null;
end
$$;

-- How many export rows have this id; null while the table is missing.
create function pg_temp.rows_with(export text) returns int language plpgsql as $$
declare
  result int;
begin
  execute 'select count(*)::int from analytics.exports where id = $1' into result
    using pg_temp.id(export);
  return result;
exception when undefined_table then
  return null;
end
$$;

-- The 'analytics.export_jobs' queue items of an export.
create function pg_temp.items(export text) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('payload', q.payload, 'requested_by', q.requested_by,
                                               'business_id', q.business_id)), '[]')
    from platform.queue q
   where q.kind = 'analytics.export_jobs' and q.payload ->> 'exportId' = pg_temp.id(export)::text
$$;

-- export_ready center rows of an export, as {user_id, job_id, export_id}; null while the column
-- is missing.
create function pg_temp.notices(export text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  execute $q$select coalesce(jsonb_agg(jsonb_build_object('user_id', n.user_id, 'job_id', n.job_id,
                                                          'export_id', n.export_id)
                                       order by n.user_id), '[]')
               from messaging.notifications n
              where n.category = 'export_ready' and n.export_id = $1$q$
    into result using pg_temp.id(export);
  return result;
exception when undefined_column then
  return null;
end
$$;

-- NotificationSaved outbox payloads of an export's center rows.
create function pg_temp.pushes(export text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  execute $q$select coalesce(jsonb_agg(o.payload - 'notificationId'), '[]')
               from platform.outbox o
               join messaging.notifications n on n.id::text = o.payload ->> 'notificationId'
              where o.name = 'NotificationSaved' and n.export_id = $1$q$
    into result using pg_temp.id(export);
  return result;
exception when undefined_column then
  return null;
end
$$;

-- Which roles may run a function; null when the function does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;

-- What a role gets when it reads analytics.exports directly: 'read', or the SQLSTATE.
create function pg_temp.direct_read(r text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id('a00'), 'role', r)::text, true);
  execute format('set local role %I', r);
  execute 'select count(*) from analytics.exports';
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return 'read';
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return sqlstate;
end
$$;

-- As Storage runs for one person (role authenticated, their token): may_read_export's answer
-- and the `exports` objects of a path they see. 'missing' or the SQLSTATE when it fails.
create function pg_temp.may(person text, object_path text) returns text language plpgsql as $$
declare
  result text;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  execute format('select analytics.may_read_export(%L, %L)::text', 'exports', object_path) into result;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return result;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return sqlstate;
end
$$;
create function pg_temp.seen(person text, object_path text) returns int language plpgsql as $$
declare
  n int;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  execute 'select count(*)::int from storage.objects where bucket_id = $1 and name = $2'
    into n using 'exports', object_path;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return n;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return null;
end
$$;

-- The filters the API saves: the queue body without its id. q holds a phone number.
create function pg_temp.filters(business text, q text default '+15125550123')
returns jsonb language sql immutable as $$
  select jsonb_build_object('businessId', pg_temp.id(business), 'statuses', jsonb_build_array('done'),
                            'q', q)
$$;

create temp table answers (name text primary key, answer jsonb);

-- Table and grants ----------------------------------------------------------------------------

select is(
  (select array_agg(a.attname::text order by a.attname)
     from pg_attribute a
    where a.attrelid = to_regclass('analytics.exports') and a.attnum > 0 and not a.attisdropped),
  array['business_id', 'created_at', 'deleted_at', 'failed_at', 'filters', 'id', 'jobs', 'kind',
        'ready_at', 'requested_by', 'size_bytes', 'state', 'storage_path', 'updated_at'],
  'Given the migrations ran, when analytics.exports is read from the catalog, then it has the columns of shape.md'
);

select is(
  array[pg_temp.direct_read('jovi_api'), pg_temp.direct_read('authenticated'),
        pg_temp.direct_read('anon'),
        (select c.relrowsecurity::text from pg_class c
          where c.oid = to_regclass('analytics.exports'))],
  array['42501', '42501', '42501', 'true'],
  'LE37. Given `jovi_api`, `authenticated` and `anon`, when they read `analytics.exports` directly, then they are refused (RLS on, no grant)'
);

select is(
  jsonb_build_object(
    'start', to_jsonb(pg_temp.runners('analytics.start_jobs_export(uuid,uuid,jsonb,integer)')),
    'to_build', to_jsonb(pg_temp.runners('analytics.export_to_build(uuid,uuid)')),
    'finish', to_jsonb(pg_temp.runners('analytics.finish_export(uuid,uuid,integer)')),
    'fail', to_jsonb(pg_temp.runners('analytics.fail_export(uuid,uuid)')),
    'read', to_jsonb(pg_temp.runners('analytics.read_export(uuid,uuid)')),
    'may_read', to_jsonb(pg_temp.runners('analytics.may_read_export(text,text)')),
    'notify', to_jsonb(pg_temp.runners('messaging.notify_export_ready(uuid,uuid,uuid)'))),
  '{"start": ["jovi_api"], "to_build": ["jovi_api"], "finish": ["jovi_api"], "fail": ["jovi_api"], "read": ["jovi_api"], "may_read": ["authenticated"], "notify": []}'::jsonb,
  'Given the new functions, when their grants are read, then the API role runs the five export functions, only authenticated runs analytics.may_read_export, and no one runs messaging.notify_export_ready'
);

select is(
  (select array_agg(k.action) from platform.queue_kinds k where k.kind = 'analytics.export_jobs'),
  array['export.run'],
  'Given the queue kinds, when ''analytics.export_jobs'' is read, then its action is export.run (the requester is checked again at claim)'
);

select is(
  (select array_agg(c.column_name || ':' || c.personal::text order by c.column_name)
     from audit.columns c
    where c.table_name = 'analytics.exports' and c.column_name in ('filters', 'jobs')),
  array['filters:true', 'jobs:false'],
  'Given audit.columns, when analytics.exports is read, then filters is personal (search text can hold a phone or a name) and jobs is not'
);

-- Queue a large export ------------------------------------------------------------------------

insert into answers values ('e01', pg_temp.start('a00', 'e01', '00a', pg_temp.filters('00a')));

select is(
  jsonb_build_object(
    'outcome', (select answer -> 'outcome' from answers where name = 'e01'),
    'state', (select answer -> 'export' -> 'state' from answers where name = 'e01'),
    'jobs', (select answer -> 'export' -> 'jobs' from answers where name = 'e01'),
    'rows', pg_temp.rows_with('e01'),
    'requested_by', pg_temp.row_of('e01') -> 'requested_by',
    'items', pg_temp.items('e01')),
  jsonb_build_object(
    'outcome', 'started', 'state', 'building', 'jobs', 3000, 'rows', 1,
    'requested_by', pg_temp.id('a00'),
    'items', jsonb_build_array(jsonb_build_object(
      'payload', jsonb_build_object('exportId', pg_temp.id('e01')),
      'requested_by', pg_temp.id('a00'), 'business_id', pg_temp.id('00a')))),
  'LE7. Given 3,000 matching jobs in business A, when the owner queues an export, then the answer is state `building` and jobs 3,000, one `analytics.exports` row and one `analytics.export_jobs` queue item whose payload is only the exportId'
);

select is(
  jsonb_build_object(
    'payload_has_phone', pg_temp.items('e01')::text like '%5125550123%',
    'payload_keys', (select jsonb_agg(k) from jsonb_object_keys(pg_temp.items('e01') -> 0 -> 'payload') k),
    'row_filters', pg_temp.row_of('e01') -> 'filters'),
  jsonb_build_object('payload_has_phone', false, 'payload_keys', jsonb_build_array('exportId'),
                     'row_filters', pg_temp.filters('00a')),
  'LE12. Given a search text filter with a phone number, when an export is queued, then the queue item''s payload holds no filter value (the filters stay on the row)'
);

insert into answers values ('e01 again', pg_temp.start('a00', 'e01', '00a', pg_temp.filters('00a')));

select is(
  jsonb_build_object(
    'same', (select answer from answers where name = 'e01 again')
              = (select answer from answers where name = 'e01'),
    'rows', pg_temp.rows_with('e01'), 'items', jsonb_array_length(pg_temp.items('e01'))),
  '{"same": true, "rows": 1, "items": 1}'::jsonb,
  'LE8. Given an export id already queued with the same body, when the owner sends it again, then the answer is the same and no second row or queue item is made'
);

insert into answers values
  ('e01 other filters', pg_temp.start('a00', 'e01', '00a', pg_temp.filters('00a', 'lopez'))),
  ('e01 by dina', pg_temp.start('a01', 'e01', '00a', pg_temp.filters('00a')));

select is(
  jsonb_build_object(
    'other_filters', (select answer -> 'outcome' from answers where name = 'e01 other filters'),
    'other_person', (select answer -> 'outcome' from answers where name = 'e01 by dina'),
    'rows', pg_temp.rows_with('e01'), 'items', jsonb_array_length(pg_temp.items('e01')),
    'requested_by', pg_temp.row_of('e01') -> 'requested_by'),
  jsonb_build_object('other_filters', 'taken', 'other_person', 'taken', 'rows', 1, 'items', 1,
                     'requested_by', pg_temp.id('a00')),
  'LE9. Given an export id already queued, when it is sent with other filters or by another person, then the answer is `taken` (409 `export_id_taken`) and nothing changes'
);

insert into answers values ('e02', pg_temp.start('a00', 'e02', '00a', pg_temp.filters('00a')));
insert into answers values ('e03', pg_temp.start('a00', 'e03', '00a', pg_temp.filters('00a')));
insert into answers values ('e04', pg_temp.start('a00', 'e04', '00a', pg_temp.filters('00a')));
insert into answers values ('e09 dina', pg_temp.start('a01', 'e09', '00a', pg_temp.filters('00a')));

select is(
  jsonb_build_object(
    'second', (select answer -> 'outcome' from answers where name = 'e02'),
    'third', (select answer -> 'outcome' from answers where name = 'e03'),
    'fourth', (select answer -> 'outcome' from answers where name = 'e04'),
    'fourth_rows', pg_temp.rows_with('e04'), 'fourth_items', jsonb_array_length(pg_temp.items('e04')),
    'other_person', (select answer -> 'outcome' from answers where name = 'e09 dina')),
  '{"second": "started", "third": "started", "fourth": "too_many", "fourth_rows": 0, "fourth_items": 0, "other_person": "started"}'::jsonb,
  'LE11. Given the owner has 3 exports `building` in business A, when they queue a fourth, then the answer is `too_many` (429 `too_many_exports`), nothing is saved, and another person still may queue'
);

insert into answers values
  ('e0a mike', pg_temp.start('a02', 'e0a', '00a', pg_temp.filters('00a'))),
  ('e0b olive in b', pg_temp.start('a00', 'e0b', '00b', pg_temp.filters('00b')));

select is(
  jsonb_build_object(
    'tech', (select answer -> 'sqlstate' from answers where name = 'e0a mike'),
    'not_member', (select answer -> 'sqlstate' from answers where name = 'e0b olive in b'),
    'rows', coalesce(pg_temp.rows_with('e0a'), -1) + coalesce(pg_temp.rows_with('e0b'), -1)),
  '{"tech": "42501", "not_member": "42501", "rows": 0}'::jsonb,
  'LE30, LE31. Given a tech (no `export.run`), or the owner of business A with businessId B, when they queue an export, then analytics.start_jobs_export refuses with 42501 and saves nothing'
);

-- Build the file ------------------------------------------------------------------------------

select is(
  pg_temp.to_build('00a', 'e01') - 'outcome',
  jsonb_build_object('state', 'building', 'requested_by', pg_temp.id('a00'),
                     'filters', pg_temp.filters('00a'), 'jobs', 3000),
  'Given a queued export, when the worker reads it with analytics.export_to_build (no caller), then it gets state, requested_by, filters and jobs'
);

insert into answers values ('finish e01', pg_temp.finish('00a', 'e01', 12345));

select is(
  (select jsonb_build_object('state', r -> 'state', 'size_bytes', r -> 'size_bytes',
                             'storage_path', r -> 'storage_path',
                             'ready', (r ->> 'ready_at') is not null)
     from pg_temp.row_of('e01') r),
  jsonb_build_object('state', 'ready', 'size_bytes', 12345,
                     'storage_path', pg_temp.path('00a', 'e01'), 'ready', true),
  'LE13. Given a queued export, when the worker saves it and calls analytics.finish_export, then the row is `ready` with its size and the path `<business_id>/<export_id>.xlsx`'
);

select is(
  pg_temp.row_of('e01') -> 'filters',
  'null'::jsonb,
  'LE15. Given a queued export, when it becomes ready, then its stored filters are cleared'
);

select is(
  jsonb_build_object('notices', pg_temp.notices('e01'), 'pushes', pg_temp.pushes('e01')),
  jsonb_build_object(
    'notices', jsonb_build_array(jsonb_build_object(
      'user_id', pg_temp.id('a00'), 'job_id', null, 'export_id', pg_temp.id('e01'))),
    'pushes', jsonb_build_array(jsonb_build_object(
      'userId', pg_temp.id('a00'), 'jobId', null, 'category', 'export_ready'))),
  'LE20. Given an export becomes ready, when the transaction commits, then the requester (and no one else) gets one `export_ready` center row with its exportId and one push'
);

create temp table ready_e01 as select pg_temp.row_of('e01') -> 'ready_at' as ready_at;
insert into answers values ('finish e01 again', pg_temp.finish('00a', 'e01', 99999));

select is(
  jsonb_build_object(
    'same', (select answer from answers where name = 'finish e01 again')
              = (select answer from answers where name = 'finish e01'),
    'notices', jsonb_array_length(pg_temp.notices('e01')),
    'pushes', jsonb_array_length(pg_temp.pushes('e01')),
    'size_bytes', pg_temp.row_of('e01') -> 'size_bytes',
    'ready_at_kept', pg_temp.row_of('e01') -> 'ready_at' = (select ready_at from ready_e01)),
  '{"same": true, "notices": 1, "pushes": 1, "size_bytes": 12345, "ready_at_kept": true}'::jsonb,
  'LE16. Given a ready export, when the same queue item runs again, then no second notification is made and the row is unchanged'
);

insert into answers values ('fail e02', pg_temp.fail('00a', 'e02'));

select is(
  (select jsonb_build_object('state', r -> 'state', 'filters', r -> 'filters',
                             'failed', (r ->> 'failed_at') is not null,
                             'storage_path', r -> 'storage_path',
                             'notices', pg_temp.notices('e02'))
     from pg_temp.row_of('e02') r),
  '{"state": "failed", "filters": null, "failed": true, "storage_path": null, "notices": []}'::jsonb,
  'LE18. Given the list grew past `EXPORT_MAX_JOBS` after queueing, when the worker calls analytics.fail_export, then the row is `failed`, its filters are cleared and no file or notice is made'
);

insert into answers values ('e05 quinn', pg_temp.start('a03', 'e05', '00a', pg_temp.filters('00a')));
insert into answers values ('finish e05', pg_temp.finish('00a', 'e05'));

select is(
  jsonb_build_object('notices', pg_temp.notices('e05'), 'pushes', pg_temp.pushes('e05')),
  jsonb_build_object(
    'notices', jsonb_build_array(jsonb_build_object(
      'user_id', pg_temp.id('a03'), 'job_id', null, 'export_id', pg_temp.id('e05'))),
    'pushes', '[]'::jsonb),
  'LE21. Given the requester is in quiet hours, when the export becomes ready, then the center row is saved and no push goes out'
);

select is(
  (select jsonb_agg(jsonb_build_object('category', n -> 'category', 'export_id', n -> 'export_id'))
     from jsonb_array_elements(
            pg_temp.api(pg_temp.id('a00'),
              format('select messaging.notifications_page(%L, null, null, 25)', pg_temp.id('00a')))
            -> 'notifications') n
    where n ->> 'category' = 'export_ready'),
  jsonb_build_array(jsonb_build_object('category', 'export_ready', 'export_id', pg_temp.id('e01'))),
  'LE23. Given the requester lists notifications, when an `export_ready` row is there, then messaging.notifications_page answers its export_id'
);

-- Read the export -----------------------------------------------------------------------------

select is(
  jsonb_build_object(
    'requester', (select jsonb_build_object('outcome', a -> 'outcome', 'state', a -> 'export' -> 'state',
                                            'storage_path', a -> 'export' -> 'storage_path')
                    from pg_temp.read('a00', '00a', 'e01') a),
    'other_holder', pg_temp.read('a01', '00a', 'e01') -> 'outcome',
    'tech', pg_temp.read('a02', '00a', 'e01') -> 'outcome'),
  jsonb_build_object(
    'requester', jsonb_build_object('outcome', 'ok', 'state', 'ready',
                                    'storage_path', pg_temp.path('00a', 'e01')),
    'other_holder', 'not_found', 'tech', 'not_found'),
  'LE32. Given owner A''s export, when another export.run holder of A (or a tech) reads it with analytics.read_export, then it is `not_found`; the requester reads it'
);

select is(
  jsonb_build_object('with_b', pg_temp.read('b00', '00b', 'e01') -> 'outcome',
                     'with_a', pg_temp.read('b00', '00a', 'e01') -> 'outcome'),
  '{"with_b": "not_found", "with_a": "not_found"}'::jsonb,
  'LE33. Given owner A''s export, when an owner of business B reads it with businessId B or A, then it is `not_found`'
);

-- Storage RLS on `exports` --------------------------------------------------------------------

-- Bob's ready export in B; Olive's e08, ready 8 days ago.
insert into answers values ('e0c bob', pg_temp.start('b00', 'e0c', '00b', pg_temp.filters('00b')));
insert into answers values ('finish e0c', pg_temp.finish('00b', 'e0c'));
insert into answers values ('e08', pg_temp.start('a00', 'e08', '00a', pg_temp.filters('00a')));
insert into answers values ('finish e08', pg_temp.finish('00a', 'e08'));
do $$
begin
  execute 'update analytics.exports set ready_at = now() - interval ''8 days'' where id = $1'
    using pg_temp.id('e08');
exception when undefined_table then
  null;
end
$$;
insert into storage.objects (bucket_id, name, owner, metadata) values
  ('exports', pg_temp.path('00a', 'e01'), pg_temp.id('a00'), '{"size": 12345}'),
  ('exports', pg_temp.path('00b', 'e0c'), pg_temp.id('b00'), '{"size": 12345}'),
  ('exports', pg_temp.path('00a', 'e08'), pg_temp.id('a00'), '{"size": 12345}');

select is(
  array[pg_temp.may('a00', pg_temp.path('00a', 'e01')), pg_temp.seen('a00', pg_temp.path('00a', 'e01'))::text,
        pg_temp.may('b00', pg_temp.path('00b', 'e0c')), pg_temp.seen('b00', pg_temp.path('00b', 'e0c'))::text],
  array['true', '1', 'true', '1'],
  'Given a ready export inside 7 days, when its requester reads the file through Storage, then analytics.may_read_export answers true and they see the object'
);

select is(
  array[pg_temp.may('a01', pg_temp.path('00a', 'e01')), pg_temp.seen('a01', pg_temp.path('00a', 'e01'))::text,
        pg_temp.may('a00', pg_temp.path('00b', 'e0c')), pg_temp.seen('a00', pg_temp.path('00b', 'e0c'))::text,
        pg_temp.may('b00', pg_temp.path('00a', 'e01')), pg_temp.seen('b00', pg_temp.path('00a', 'e01'))::text,
        pg_temp.may('a00', pg_temp.path('00a', 'e08')), pg_temp.seen('a00', pg_temp.path('00a', 'e08'))::text],
  array['false', '0', 'false', '0', 'false', '0', 'false', '0'],
  'LE36. Given Storage RLS on `exports`, when a member reads another person''s export file, or a file of another business (or one ready more than 7 days ago), then `analytics.may_read_export` answers false and the object is not seen'
);

-- The requester loses export.run --------------------------------------------------------------

-- Lou queues e06 and e07; e07 becomes ready and is in Storage; then his role loses export.run.
insert into answers values ('e06 lou', pg_temp.start('a04', 'e06', '00a', pg_temp.filters('00a')));
insert into answers values ('e07 lou', pg_temp.start('a04', 'e07', '00a', pg_temp.filters('00a')));
insert into answers values ('finish e07', pg_temp.finish('00a', 'e07'));
insert into storage.objects (bucket_id, name, owner, metadata) values
  ('exports', pg_temp.path('00a', 'e07'), pg_temp.id('a04'), '{"size": 12345}');
create temp table lou_before as
  select pg_temp.may('a04', pg_temp.path('00a', 'e07')) as may,
         pg_temp.seen('a04', pg_temp.path('00a', 'e07')) as seen;
delete from identity.role_permissions
 where role_id = pg_temp.id('af0') and permission_key = 'export.run';

-- Claims every due item as the worker does (no caller); the ids it answered.
create temp table claimed as
  select coalesce(pg_temp.api(null, 'select coalesce(jsonb_agg(id), ''[]'') from platform.claim_queue(100)'),
                  '[]') as ids;

create temp table e06_item as
  select q.id, q.state from platform.queue q
   where q.kind = 'analytics.export_jobs' and q.payload ->> 'exportId' = pg_temp.id('e06')::text;

select is(
  jsonb_build_object(
    'queued', (select answer -> 'outcome' from answers where name = 'e06 lou'),
    'answered', (select c.ids ? (i.id::text) from claimed c, e06_item i),
    'state', (select state from e06_item),
    'notices', pg_temp.notices('e06'),
    'row_state', pg_temp.row_of('e06') -> 'state'),
  '{"queued": "started", "answered": false, "state": "dropped", "notices": [], "row_state": "building"}'::jsonb,
  'LE34. Given the requester lost `export.run` after queueing, when the worker claims the item, then it is dropped (B225) and no file or notification is made'
);

select is(
  array[(select may from lou_before), (select seen from lou_before)::text,
        pg_temp.may('a04', pg_temp.path('00a', 'e07')), pg_temp.seen('a04', pg_temp.path('00a', 'e07'))::text,
        (pg_temp.read('a04', '00a', 'e07') ->> 'outcome')],
  array['true', '1', 'false', '0', 'not_found'],
  'LE35. Given the requester lost `export.run`, when they get the export, then the database answers not_found; and Storage RLS refuses their read of the file'
);

select is(
  (select count(*)::int from platform.queue q
    where q.kind = 'analytics.export_jobs' and q.payload ->> 'exportId' = pg_temp.id('e06')::text),
  1,
  'Given the item kind ''analytics.export_jobs'' (fixture guard), when the dropped item is looked up, then exactly one exists'
);

-- Late retries and the audit row ---------------------------------------------------------------

-- e10: Olive's export, still building 61 minutes after it was queued (the API shows failed).
-- e11: Olive's building export whose item runs twice (Storage was down the first time).
insert into analytics.exports (id, business_id, requested_by, kind, filters, jobs, created_at)
values (pg_temp.id('e10'), pg_temp.id('00a'), pg_temp.id('a00'), 'jobs', pg_temp.filters('00a'),
        3000, now() - interval '61 minutes'),
       (pg_temp.id('e11'), pg_temp.id('00a'), pg_temp.id('a00'), 'jobs', pg_temp.filters('00a'),
        3000, now());
insert into answers values ('finish e10 late', pg_temp.finish('00a', 'e10'));

select is(
  (select jsonb_build_object('outcome', (select answer -> 'outcome' from answers
                                          where name = 'finish e10 late'),
                             'state', r -> 'state', 'filters', r -> 'filters',
                             'failed', (r ->> 'failed_at') is not null,
                             'storage_path', r -> 'storage_path',
                             'notices', pg_temp.notices('e10'), 'pushes', pg_temp.pushes('e10'))
     from pg_temp.row_of('e10') r),
  '{"outcome": "failed", "state": "failed", "filters": null, "failed": true, "storage_path": null, "notices": [], "pushes": []}'::jsonb,
  'LE38. Given an export still `building` past EXPORT_GIVE_UP_MINUTES, when a late retry calls analytics.finish_export, then it becomes `failed` with no notice or push'
);

create function pg_temp.record(person text, export text) returns jsonb language sql as $$
  select pg_temp.api(pg_temp.id(person),
    format('select to_jsonb(audit.record_queued_jobs_export(%L, %L, 3000))',
           pg_temp.id('00a'), pg_temp.id(export)))
$$;
insert into answers values ('record e11', pg_temp.record('a00', 'e11'));
insert into answers values ('record e11 again', pg_temp.record('a00', 'e11'));
insert into answers values ('record e11 dina', pg_temp.record('a01', 'e11'));
insert into answers values ('record e11 mike', pg_temp.record('a02', 'e11'));

select is(
  jsonb_build_object(
    'same', (select answer from answers where name = 'record e11 again')
              = (select answer from answers where name = 'record e11'),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('actor', l.actor_user_id,
                                                          'table', l.table_name, 'after', l.after)),
                             '[]')
               from audit.log l
              where l.row_id = pg_temp.id('e11') and l.action = 'export.run'),
    'dina', (select answer -> 'sqlstate' from answers where name = 'record e11 dina'),
    'mike', (select answer -> 'sqlstate' from answers where name = 'record e11 mike')),
  jsonb_build_object(
    'same', true,
    'rows', jsonb_build_array(jsonb_build_object('actor', pg_temp.id('a00'),
                                                 'table', 'analytics.exports',
                                                 'after', '{"jobs": 3000}'::jsonb)),
    'dina', '42501', 'mike', '42501'),
  'LE39. Given a queued export''s item runs again after a failed try, when the requester''s audit row is recorded again, then there is still one `export.run` row for the export; another owner or a tech is refused with 42501'
);

select is(
  pg_temp.runners('audit.record_queued_jobs_export(uuid,uuid,integer)'),
  array['jovi_api'],
  'Given audit.record_queued_jobs_export, when its grants are read, then only the API role runs it'
);

-- Give up on stuck exports (review of PR #510) ------------------------------------------------

-- e12: Olive's export whose queue item parked, still building 61 minutes after it was queued.
-- e13: Olive's export queued just now, still building. e14: a deleted building export, 61 minutes.
insert into analytics.exports (id, business_id, requested_by, kind, filters, jobs, created_at,
                               deleted_at)
values (pg_temp.id('e12'), pg_temp.id('00a'), pg_temp.id('a00'), 'jobs', pg_temp.filters('00a'),
        3000, now() - interval '61 minutes', null),
       (pg_temp.id('e13'), pg_temp.id('00a'), pg_temp.id('a00'), 'jobs', pg_temp.filters('00a'),
        3000, now(), null),
       (pg_temp.id('e14'), pg_temp.id('00a'), pg_temp.id('a00'), 'jobs', pg_temp.filters('00a'),
        3000, now() - interval '61 minutes', now());
insert into platform.queue (business_id, kind, payload, run_at, state, tries)
values (pg_temp.id('00a'), 'analytics.export_jobs',
        jsonb_build_object('exportId', pg_temp.id('e12')), now() - interval '61 minutes',
        'parked', 5);

-- Runs the sweep as the owner (pg_cron does); null while the function is missing.
create function pg_temp.give_up() returns int language plpgsql as $$
declare
  result int;
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  execute 'select analytics.give_up_exports()' into result;
  return result;
exception when undefined_function then
  return null;
end
$$;
insert into answers values ('give up', to_jsonb(pg_temp.give_up()));
insert into answers values ('give up again', to_jsonb(pg_temp.give_up()));

select is(
  (select jsonb_build_object(
     -- At least e12; other rows of this file may be past the give-up time too.
     'ran', coalesce((select (answer)::int >= 1 from answers where name = 'give up'), false),
     'again', (select answer from answers where name = 'give up again'),
     'parked', jsonb_build_object('state', p -> 'state', 'filters', p -> 'filters',
                                  'failed', (p ->> 'failed_at') is not null,
                                  'notices', pg_temp.notices('e12'), 'pushes', pg_temp.pushes('e12')),
     'fresh', jsonb_build_object('state', f -> 'state', 'filters', (f -> 'filters') is not null),
     'deleted', jsonb_build_object('state', d -> 'state', 'filters', (d -> 'filters') is not null))
     from pg_temp.row_of('e12') p, pg_temp.row_of('e13') f, pg_temp.row_of('e14') d),
  '{"ran": true, "again": 0,
    "parked": {"state": "failed", "filters": null, "failed": true, "notices": [], "pushes": []},
    "fresh": {"state": "building", "filters": true},
    "deleted": {"state": "building", "filters": true}}'::jsonb,
  'LE40. Given an export still `building` past EXPORT_GIVE_UP_MINUTES (its queue item parked or dropped), when analytics.give_up_exports runs, then it becomes `failed` with its filters cleared and no notice; a fresh or deleted export is left alone, and a second run changes nothing'
);

select is(
  pg_temp.runners('analytics.give_up_exports()'),
  '{}'::text[],
  'Given analytics.give_up_exports, when its grants are read, then no role runs it (pg_cron runs it as the owner)'
);

select results_eq(
  $$select jobname::text, schedule::text, command::text from cron.job
     where jobname = 'give-up-exports'$$,
  $$values ('give-up-exports', '7-57/10 * * * *', 'select analytics.give_up_exports()')$$,
  'LE41. Given the migrations ran, when cron.job is read, then one ''give-up-exports'' job runs analytics.give_up_exports() every 10 minutes from minute 7'
);

select * from finish();
rollback;
