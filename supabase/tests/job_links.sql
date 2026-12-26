-- B653: when a link ends, in the database. Spec: agent-os/specs/2026-12-25-2200-job-by-link/b653.md.
-- The answers of the four routes: job-links.routes.db.test.ts. Two calls at once:
-- job-links.repo.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b653 links ' || name)::uuid $$;

-- Business a: Olive (owner) and Ann (tech).
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('olive'), '+15556530101', now()), (pg_temp.id('ann'), '+15556530102', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('olive'), '+15556530101', 'Olive'), (pg_temp.id('ann'), '+15556530102', 'Ann');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('a'), 'Key Pro', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('owner'), pg_temp.id('a'), 'owner', 'Owner'),
  (pg_temp.id('technician'), pg_temp.id('a'), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('a'), pg_temp.id('owner'), key from identity.permissions
  union all select pg_temp.id('a'), pg_temp.id('technician'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('a'), pg_temp.id('olive'), pg_temp.id('owner')),
  (pg_temp.id('a'), pg_temp.id('ann'), pg_temp.id('technician'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('type'), pg_temp.id('a'), 'rekey', 'Rekey', 'key', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('cust'), pg_temp.id('a'), '+15551653101', 'Grace', '7 Cedar Ct', 1);

-- A new job: for now, or at a time.
create function pg_temp.job(tag text, at timestamptz default null) returns uuid language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, scheduled_at, urgent)
  values (pg_temp.id(tag), pg_temp.id('a'), pg_temp.id('cust'), pg_temp.id('type'), '7 Cedar Ct',
          pg_temp.id('olive'), at, at is null)
  returning id
$$;
grant usage on schema extensions to jovi_api;

-- One statement for one caller. A failure answers {error: SQLSTATE}.
create function pg_temp.call(person uuid, statement text, as_role text default 'jovi_api') returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute format('set local role %I', as_role);
  begin
    execute statement into answer;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return coalesce(answer, 'null'::jsonb);
end
$$;
create function pg_temp.as_olive(statement text) returns jsonb language sql as
  $$ select pg_temp.call(pg_temp.id('olive'), statement) $$;
-- A value as text, or the SQLSTATE it fails with, so a missing table fails only its own line.
create function pg_temp.value_of(statement text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute statement into answer;
  return answer;
exception when others then
  return sqlstate;
end
$$;
create function pg_temp.run(statement text) returns void language plpgsql as $$
begin
  execute statement;
exception when others then
  null;
end
$$;

create function pg_temp.send(job text, name text, phone text) returns jsonb language sql as $$
  select pg_temp.as_olive(format(
    'select to_jsonb(dispatch.send_link(%L, %L, null, %L, %L, 40::smallint, sha256(%L)))',
    pg_temp.id('a'), pg_temp.id(job), name, phone, gen_random_uuid()::text))
$$;
-- The newest link of a job (by name when given), as one line: how it ended, and its end.
create function pg_temp.link(job text, name text default null) returns text language sql as $$
  select pg_temp.value_of(format(
    $q$select concat_ws(' ', coalesce(l.end_reason, 'works'),
         case when l.ends_at is null then 'no limit'
              when l.ends_at = now() + interval '2 hours' then '2 hours'
              when l.ends_at = jobs.start_of(l.business_id, l.job_id) then 'start'
              else 'other' end)
       from dispatch.job_links l join identity.outside_techs o on o.user_id = l.tech_id
      where l.job_id = %L and (%L::text is null or o.name = %L)
      order by l.created_at desc limit 1$q$, pg_temp.id(job), name, name))
$$;
create function pg_temp.field(job text, column_name text, name text) returns text language sql as $$
  select pg_temp.value_of(format(
    'select l.%I::text from dispatch.job_links l join identity.outside_techs o on o.user_id = l.tech_id
      where l.job_id = %L and o.name = %L', column_name, pg_temp.id(job), name))
$$;
create function pg_temp.status_of(job text) returns text language sql as
  $$ select status from jobs.jobs where id = pg_temp.id(job) $$;
create function pg_temp.answer_link(job text, name text, answer text) returns void language sql as $$
  select pg_temp.run(format(
    'update dispatch.job_offers f set answer = %L, answered_at = now() from dispatch.job_links l
      join identity.outside_techs o on o.user_id = l.tech_id
     where f.id = l.offer_id and l.job_id = %L and o.name = %L', answer, pg_temp.id(job), name))
$$;
create function pg_temp.past_end(job text, name text) returns void language sql as $$
  select pg_temp.run(format(
    'update dispatch.job_links l set ends_at = now() - interval ''1 minute'' from identity.outside_techs o
      where o.user_id = l.tech_id and l.job_id = %L and o.name = %L', pg_temp.id(job), name))
$$;

-- When a link ends

select pg_temp.job(j, at) from (values ('later', now() + interval '1 day'), ('two', now() + interval '2 hours'),
  ('now', null), ('past', now() - interval '1 day'), ('soon', now() + interval '30 minutes')) x(j, at);
select pg_temp.send(j, 'Rosa', '+15556539101') from unnest(array['later', 'two', 'now', 'past', 'soon']) j;
select results_eq(
  $$select j, pg_temp.link(j) from unnest(array['later', 'two', 'now', 'past', 'soon']) with ordinality x(j, n) order by n$$,
  $$values ('later', 'works start'), ('two', 'works 2 hours'), ('now', 'works 2 hours'),
           ('past', 'works 2 hours'), ('soon', 'works 2 hours')$$,
  'Given a job 2 hours away or more, when a link is made, then it ends at the job''s start; for now, a past time or sooner than that, 2 hours after it was made'
);

-- The link to the job for tomorrow was made long ago; the job moves.
select pg_temp.run(format('update dispatch.job_links set created_at = now() - interval ''5 hours'' where job_id = %L',
                          pg_temp.id('later')));
create temp table moved as
  select pg_temp.as_olive(format('select jobs.edit_job(%L, %L, %L)', pg_temp.id('a'), pg_temp.id('later'),
           jsonb_build_object('scheduled_at', now() + interval '3 days'))) ->> 'error' as far_error,
         pg_temp.link('later') as far;
select pg_temp.as_olive(format('select jobs.edit_job(%L, %L, %L)', pg_temp.id('a'), pg_temp.id('later'),
         jsonb_build_object('scheduled_at', now() + interval '10 minutes')));
select results_eq(
  $$select far_error, far, pg_temp.link('later') from moved$$,
  $$values (null::text, 'works start', 'works 2 hours')$$,
  'Given a waiting link, when the job''s time changes, then it ends by the new time, counted from the change'
);

-- alone: one link. both: a link and Ann's offer. pair: two links, one past its end. held: accepted.
select pg_temp.job(j) from unnest(array['alone', 'both', 'pair', 'held']) j;
select pg_temp.send('alone', 'Rosa', '+15556539101'), pg_temp.send('both', 'Rosa', '+15556539101'),
       pg_temp.send('pair', 'Rosa', '+15556539101'), pg_temp.send('pair', 'Sam', '+15556539102'),
       pg_temp.send('held', 'Rosa', '+15556539101');
select pg_temp.as_olive(format('select dispatch.send_offers(%L, %L, array[%L]::uuid[], null)',
         pg_temp.id('a'), pg_temp.id('both'), pg_temp.id('ann')));
select pg_temp.answer_link('held', 'Rosa', 'accepted');
update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('ann') where id = pg_temp.id('held');
select pg_temp.past_end(j, 'Rosa') from unnest(array['alone', 'both', 'pair']) j;
select pg_temp.run('select dispatch.end_old_links(100)');
select results_eq(
  $$select j, pg_temp.link(j, 'Rosa'), pg_temp.status_of(j),
           (select count(*)::int from dispatch.job_offers o where o.job_id = pg_temp.id(j) and o.answer is null)
      from unnest(array['alone', 'both', 'pair']) with ordinality x(j, n) order by n$$,
  $$values ('alone', 'ran_out other', 'new', 0), ('both', 'ran_out other', 'offered', 1),
           ('pair', 'ran_out other', 'offered', 1)$$,
  'Given a waiting link past its end, when the timer runs, then its offer closes, and with no one else asked the job is new again; with an open offer or link left it stays offered'
);

-- An accepted link has no end; its job's start has passed.
update jobs.jobs set scheduled_at = now() - interval '1 day', urgent = false where id = pg_temp.id('held');
select pg_temp.run('select dispatch.end_old_links(100)');
select is(pg_temp.link('held'), 'works no limit',
  'Given an accepted link, when the job''s start passes, then the timer leaves it');

select pg_temp.job(j) from unnest(array['app', 'assigned', 'pulled', 'canceled']) j;
select pg_temp.send(j, 'Rosa', '+15556539101') from unnest(array['app', 'assigned', 'pulled', 'canceled']) j;
select pg_temp.as_olive(format('select dispatch.send_offers(%L, %L, array[%L]::uuid[], null)',
         pg_temp.id('a'), pg_temp.id('app'), pg_temp.id('ann')));
select pg_temp.call(pg_temp.id('ann'), format('select dispatch.accept_offer(%L, %L)', pg_temp.id('a'), pg_temp.id('app')));
select pg_temp.as_olive(format('select dispatch.assign_job(%L, %L, %L, true)', pg_temp.id('a'), pg_temp.id('assigned'), pg_temp.id('ann')));
select pg_temp.as_olive(format('select dispatch.pull_back_job(%L, %L)', pg_temp.id('a'), pg_temp.id('pulled')));
select pg_temp.as_olive(format('select jobs.cancel_job(%L, %L, ''Customer changed their mind'')', pg_temp.id('a'), pg_temp.id('canceled')));
-- All in this one transaction: the link is over as soon as the call returns.
select results_eq(
  $$select j, split_part(pg_temp.link(j), ' ', 1)
      from unnest(array['app', 'assigned', 'pulled', 'canceled']) with ordinality x(j, n) order by n$$,
  $$values ('app', 'someone_else'), ('assigned', 'someone_else'), ('pulled', 'stopped'), ('canceled', 'canceled')$$,
  'Given a waiting link, when a tech accepts in the app, or the job is assigned, pulled back or canceled, then the link is over in the same transaction, with the right reason'
);

-- Accepted as B654 will: the offer is accepted and the job theirs.
select pg_temp.job(j) from unnest(array['taken', 'given', 'dropped']) j;
select pg_temp.send(j, 'Rosa', '+15556539101') from unnest(array['taken', 'given', 'dropped']) j;
select pg_temp.answer_link(j, 'Rosa', 'accepted') from unnest(array['taken', 'given', 'dropped']) j;
select pg_temp.run(format(
  'update jobs.jobs set status = ''accepted'', tech_id = (select tech_id from dispatch.job_links where job_id = %L) where id = %L',
  pg_temp.id(j), pg_temp.id(j))) from unnest(array['taken', 'given', 'dropped']) j;
select pg_temp.as_olive(format('select dispatch.take_back_job(%L, %L)', pg_temp.id('a'), pg_temp.id('taken')));
select pg_temp.answer_link('given', 'Rosa', 'handed_back');
select pg_temp.as_olive(format('select jobs.cancel_job(%L, %L, ''Customer changed their mind'')', pg_temp.id('a'), pg_temp.id('dropped')));
-- Sending again opens the same offer: the old row stays ended.
select pg_temp.send('taken', 'Rosa', '+15556539101');
select results_eq(
  $$select j, pg_temp.value_of(format('select string_agg(coalesce(end_reason, ''works''), '', '' order by ended_at nulls last)
                                         from dispatch.job_links where job_id = %L', pg_temp.id(j)))
      from unnest(array['taken', 'given', 'dropped']) with ordinality x(j, n) order by n$$,
  $$values ('taken', 'taken_back, works'), ('given', 'given_back'), ('dropped', 'canceled')$$,
  'Given an accepted link, when the job is taken back, given back or canceled, then the link is over for good'
);

-- Pia waits on two jobs; on one of them Sam waits too.
select pg_temp.job(j) from unnest(array['pia', 'shared']) j;
select pg_temp.send('pia', 'Pia', '+15556539103'), pg_temp.send('shared', 'Pia', '+15556539103'),
       pg_temp.send('shared', 'Sam', '+15556539102');
create temp table pia as
  select pg_temp.field('pia', 'tech_id', 'Pia') as person;
select pg_temp.as_olive(format('select identity.remove_outside_tech(%L, %L)', pg_temp.id('a'), person))
  from pia where person ~ '^[0-9a-f-]{36}$';
select results_eq(
  $$select pg_temp.value_of(format('select count(*) || '' '' || count(ended_at) from dispatch.job_links where tech_id = %L', person)),
           pg_temp.status_of('pia'), pg_temp.status_of('shared'), pg_temp.link('shared', 'Sam')
      from pia$$,
  $$values ('2 2', 'new', 'offered', 'works 2 hours')$$,
  'Given a person with waiting links, when they are removed, then every link stops and a job with no one else asked is new again'
);

select results_eq(
  $$select f.name,
           pg_temp.call(pg_temp.id('olive'), f.statement, 'jovi_api') ->> 'error',
           pg_temp.call(pg_temp.id('olive'), f.statement, 'authenticated') ->> 'error'
      from (values
        ('read', 'select to_jsonb(count(*)) from dispatch.job_links'),
        ('swap_link_token', format('select to_jsonb(dispatch.swap_link_token(%1$L, %1$L, %1$L, sha256(''x'')))', pg_temp.id('a'))),
        ('link_answer', 'select to_jsonb(dispatch.link_answer(null))'),
        ('link_facts', format('select to_jsonb(dispatch.link_facts(%1$L, %1$L))', pg_temp.id('a'))),
        ('link_ends_at', format('select to_jsonb(dispatch.link_ends_at(%1$L, %1$L))', pg_temp.id('a'))),
        ('need_tech_again', format('select to_jsonb(dispatch.need_tech_again(%1$L, %1$L)::text)', pg_temp.id('a'))),
        ('end_links_of', format('select to_jsonb(dispatch.end_links_of(%1$L, %1$L)::text)', pg_temp.id('a'))),
        ('move_link_ends', format('select to_jsonb(dispatch.move_link_ends(%1$L, %1$L)::text)', pg_temp.id('a'))),
        ('end_old_links', 'select to_jsonb(dispatch.end_old_links(1)::text)'),
        ('has_tech', format('select to_jsonb(jobs.has_tech(%1$L, %1$L))', pg_temp.id('a')))) f(name, statement)$$,
  $$select name, '42501', '42501'
      from unnest(array['read', 'swap_link_token', 'link_answer', 'link_facts', 'link_ends_at', 'need_tech_again',
                        'end_links_of', 'move_link_ends', 'end_old_links', 'has_tech']) name$$,
  'Given `jovi_api` or `authenticated`, when they read `dispatch.job_links` or call a core, then 42501'
);

select * from finish();
rollback;
