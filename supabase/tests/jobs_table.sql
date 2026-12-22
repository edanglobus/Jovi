-- B371 acceptance: the "late" and "needs you" rules and who may call the Jobs table functions.
-- Spec: agent-os/specs/2026-12-22-1800-jobs-table-api
-- Rows, groups, totals, pages, permissions and index use run through the real route in
-- apps/api/src/modules/jobs/adapters/http/jobs-table.routes.db.test.ts.
-- Names the builder must match (shape.md "The rules"):
--   jobs.late_since(status text, start timestamptz, status_changed_at timestamptz, at timestamptz)
--   jobs.needs_you(status text, start timestamptz, status_changed_at timestamptz, at timestamptz,
--                  day_start timestamptz)
--   identity.member_phone(business uuid, person uuid), jobs.jobs_table(...)
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- The moment is noon on 2031-03-05 in Chicago; that day began at 06:00Z.
-- Times are minutes before the moment. Answers 'start', 'changed' or 'null'.
create function pg_temp.late(status text, start_ago integer, changed_ago integer) returns text
language plpgsql as $$
declare
  at timestamptz := '2031-03-05 18:00Z';
  start timestamptz := at - make_interval(mins => start_ago);
  changed timestamptz := at - make_interval(mins => changed_ago);
  since timestamptz;
begin
  since := jobs.late_since(status, start, changed, at);
  return case when since is null then 'null' when since = start then 'start'
              when since = changed then 'changed' else since::text end;
exception when undefined_function then
  return 'missing: ' || sqlerrm;
end
$$;
create function pg_temp.needs(status text, start timestamptz, changed_ago integer default 5)
returns text language plpgsql as $$
declare
  at timestamptz := '2031-03-05 18:00Z';
begin
  return coalesce(jobs.needs_you(status, start, at - make_interval(mins => changed_ago), at,
                                 '2031-03-05 06:00Z'::timestamptz), 'null');
exception when undefined_function then
  return 'missing: ' || sqlerrm;
end
$$;

-- Late
select is(
  pg_temp.late('accepted', 14, 200) || ',' || pg_temp.late('accepted', 15, 200),
  'null,start',
  'Given an accepted job 14 minutes past its start, then lateSince is null; at 15 minutes it is the start'
);
select is(
  pg_temp.late('on_the_way', 90, 59) || ',' || pg_temp.late('on_the_way', 90, 60),
  'null,start',
  'Given a job on the way for 59 minutes, then it is not late; at 60 minutes it is, counted from its start'
);
select is(
  pg_temp.late('on_the_way', -30, 59) || ',' || pg_temp.late('on_the_way', -30, 60),
  'null,changed',
  'Given a job on the way for 60 minutes whose start has not come yet, then it is late from when the tech set off'
);

-- jobs.stuck_since reads now(), which stands still in this transaction. Triggers and keys are
-- off for the two rows, as in hot_query_plans.sql.
set local session_replication_role = replica;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, address, scheduled_at,
                       created_by, tech_id, status_changed_at, number, duration_minutes)
  select md5('stuck ' || m)::uuid, md5('b371')::uuid, md5('customer')::uuid, md5('type')::uuid,
         'on_the_way', '1 Main St', now() - interval '2 hours', md5('owner')::uuid,
         md5('tech')::uuid, now() - make_interval(mins => m), 1000 + m, 60
    from unnest(array[59, 60]) m;
set local session_replication_role = origin;

create function pg_temp.both(minutes integer) returns text language plpgsql as $$
declare
  job jobs.jobs;
begin
  select * into strict job from jobs.jobs where id = md5('stuck ' || minutes)::uuid;
  return (jobs.late_since(job.status, job.scheduled_at, job.status_changed_at, now()) is not null)::text
    || '=' || (jobs.stuck_since(job.business_id, job.id) is not null)::text;
exception when undefined_function then
  return 'missing: ' || sqlerrm;
end
$$;
select is(
  pg_temp.both(59) || ',' || pg_temp.both(60),
  'false=false,true=true',
  'Given a job on the way, when jobs.late_since and jobs.stuck_since are read at 59 and 60 minutes, then they agree'
);
select is(
  (select string_agg(s || ' ' || pg_temp.late(s, 300, 300), ',' order by n)
     from unnest(array['new', 'offered', 'arrived', 'done', 'canceled']) with ordinality u(s, n)),
  'new null,offered null,arrived null,done null,canceled null',
  'Given a new, offered, arrived, done or canceled job past its start, then lateSince is null'
);

-- Needs you
select is(
  pg_temp.needs('accepted', '2031-03-05 17:45Z') || ',' || pg_temp.needs('on_the_way', '2031-03-05 17:00Z', 60),
  'late,late',
  'Given a late job, then needsYou is late'
);
select is(
  (select string_agg(pg_temp.needs(s, start), ',')
     from unnest(array['new', 'offered']) s,
          unnest(array['2031-03-05 20:00Z', '2031-03-09 18:00Z']::timestamptz[]) start),
  'no_tech,no_tech,no_tech,no_tech',
  'Given a new or offered job with no tech, today or on a later day, then needsYou is no_tech'
);
select is(
  pg_temp.needs('arrived', '2031-03-05 05:59Z') || ',' || pg_temp.needs('arrived', '2031-03-05 06:00Z'),
  'not_closed,null',
  'Given an arrived job that started before today, then needsYou is not_closed; one that started today is null'
);
select is(
  pg_temp.needs('on_the_way', '2031-03-04 23:00Z', 59) || ',' || pg_temp.needs('on_the_way', '2031-03-05 16:00Z', 59),
  'not_closed,null',
  'Given a job on the way for less than 60 minutes that started before today, then needsYou is not_closed'
);
select is(
  pg_temp.needs('accepted', '2031-03-04 18:00Z'),
  'late',
  'Given an accepted job from yesterday, then needsYou is late, not not_closed'
);
select is(
  (select string_agg(pg_temp.needs(s, start, 300), ',')
     from unnest(array['done', 'canceled']) s,
          unnest(array['2031-03-04 18:00Z', '2031-03-05 16:00Z']::timestamptz[]) start),
  'null,null,null,null',
  'Given a done or canceled job, then needsYou is null'
);

-- Who may call what. By name, so the arguments of jobs.jobs_table stay the builder's choice.
create function pg_temp.callers(fn text) returns text language sql as $$
  select case when count(p.oid) = 0 then 'missing'
              else coalesce(string_agg(distinct r, ',' order by r)
                     filter (where has_function_privilege(r, p.oid, 'EXECUTE')), 'none') end
    from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
    left join pg_proc p on p.pronamespace::regnamespace::text || '.' || p.proname = fn
$$;
select is(
  pg_temp.callers('jobs.jobs_table'),
  'jovi_api',
  'Given a signed-in person at the database, when they call jobs.jobs_table, then it is refused (only jovi_api may)'
);
select is(
  pg_temp.callers('jobs.late_since') || ',' || pg_temp.callers('jobs.needs_you') || ',' || pg_temp.callers('identity.member_phone'),
  'none,none,none',
  'Given jovi_api or a signed-in person, when they call jobs.late_since, jobs.needs_you or identity.member_phone, then it is refused'
);

-- The shared filter function has no name in the spec: it is the jobs.* function that reads
-- jobs.jobs and that both lists call.
select is(
  (select coalesce(string_agg(distinct pg_temp.callers('jobs.' || f.proname), ','), 'missing')
     from pg_proc f
    where f.pronamespace = 'jobs'::regnamespace and f.prosrc ~ '\mjobs\.jobs\M'
      and (select count(distinct l.proname) from pg_proc l
            where l.pronamespace = 'jobs'::regnamespace
              and l.proname in ('search_jobs', 'jobs_table')
              and l.prosrc ~ ('\mjobs\.' || f.proname || '\s*\(')) = 2),
  'none',
  'Given the filter that search_jobs and jobs_table share, when jovi_api calls it, then it is refused'
);

select * from finish();
rollback;
