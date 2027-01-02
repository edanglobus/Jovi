-- B654: the page behind the link, in the database. Spec: agent-os/specs/2026-12-25-2200-job-by-link/b654.md
-- ("Database": the answer's shape). Cookie, words and statuses: job-link.page.db.test.ts and
-- job-link.page.test.ts. Two calls at once: job-link-page.repo.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b654 page ' || name)::uuid $$;

-- Key Pro: Olive (owner), Ann (tech), Hal (assigns jobs only), Mae (manages the team only).
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(who), '+1555654010' || n, now()
    from unnest(array['olive', 'ann', 'hal', 'mae']) with ordinality x(who, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(who), '+1555654010' || n, initcap(who)
    from unnest(array['olive', 'ann', 'hal', 'mae']) with ordinality x(who, n);
insert into identity.businesses (id, name, phone, time_zone, default_tech_percent) values
  (pg_temp.id('a'), 'Key Pro', '+15125550100', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('owner'), pg_temp.id('a'), 'owner', 'Owner'),
  (pg_temp.id('technician'), pg_temp.id('a'), 'technician', 'Technician'),
  (pg_temp.id('dispatcher'), pg_temp.id('a'), 'dispatcher', 'Dispatcher'),
  (pg_temp.id('manager'), pg_temp.id('a'), 'manager', 'Manager');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('a'), pg_temp.id('owner'), key from identity.permissions
  union all select pg_temp.id('a'), pg_temp.id('technician'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all select pg_temp.id('a'), pg_temp.id('dispatcher'), k from unnest(array['job.assign', 'job.view_all']) k
  union all select pg_temp.id('a'), pg_temp.id('manager'), 'team.manage';
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('a'), pg_temp.id('olive'), pg_temp.id('owner')),
  (pg_temp.id('a'), pg_temp.id('ann'), pg_temp.id('technician')),
  (pg_temp.id('a'), pg_temp.id('hal'), pg_temp.id('dispatcher')),
  (pg_temp.id('a'), pg_temp.id('mae'), pg_temp.id('manager'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('type'), pg_temp.id('a'), 'rekey', 'Rekey', 'key', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('cust'), pg_temp.id('a'), '+15551654101', 'Grace', '7 Cedar Ct', 1);

-- New jobs for now, with a picked place and maybe their own percent.
create function pg_temp.jobs(tags text[], percent smallint default null) returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, urgent, notes, job_percent)
  select pg_temp.id(tag), pg_temp.id('a'), pg_temp.id('cust'), pg_temp.id('type'), '7 Cedar Ct',
         pg_temp.id('olive'), true, 'Gate code 4417', percent
    from unnest(tags) tag;
  insert into jobs.job_places (business_id, job_id, city, postal_code, lat, lng)
  select pg_temp.id('a'), pg_temp.id(tag), 'Austin', '78702', 30.26, -97.71 from unnest(tags) tag;
$$;
grant usage on schema extensions to jovi_api;

-- One statement for one caller, or for nobody (null). A failure answers {error: SQLSTATE}.
create function pg_temp.call(person uuid, statement text, as_role text default 'jovi_api') returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims', case when person is null then '' else
                     json_build_object('sub', person, 'role', 'authenticated')::text end, true);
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
-- A value as text, or the SQLSTATE it fails with, so a missing column fails only its own line.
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

-- A link with the token `token`. Rosa's phone ends with 9101, Sam's with 9102.
create function pg_temp.send(job text, token text, name text default 'Rosa', percent int default 55) returns jsonb
language sql as $$
  select pg_temp.as_olive(format(
    'select to_jsonb(dispatch.send_link(%L, %L, null, %L, %L, %L::smallint, sha256(%L)))',
    pg_temp.id('a'), pg_temp.id(job), name,
    case name when 'Rosa' then '+15556549101' else '+15556549102' end, percent, token))
$$;
create function pg_temp.link_id(token text) returns uuid language sql as
  $$ select id from dispatch.job_links where token_hash = sha256(token::bytea) $$;
create function pg_temp.renew(job text, old_token text, token text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select dispatch.renew_link(%L, %L, %L, sha256(%L))',
    pg_temp.id('a'), pg_temp.id(job), pg_temp.link_id(old_token), token))
$$;

-- The three doors, as the page calls them: with no caller.
create function pg_temp.page(token text, browser text default null) returns jsonb language sql as $$
  select pg_temp.call(null, format('select dispatch.job_link_page(sha256(%L), sha256(%L))', token, browser))
$$;
create function pg_temp.accept(token text, browser text default 'phone', digits text default '9101') returns jsonb
language sql as $$
  select pg_temp.call(null, format('select dispatch.accept_job_link(sha256(%L), sha256(%L), %L)', token, browser, digits))
$$;
create function pg_temp.decline(token text) returns jsonb language sql as $$
  select pg_temp.call(null, format('select dispatch.decline_job_link(sha256(%L))', token))
$$;
-- An answer in short: "waiting", "waiting 4" after wrong digits, or "error 42883".
create function pg_temp.short(answer jsonb) returns text language sql as $$
  select coalesce('error ' || (answer ->> 'error'),
                  concat_ws(' ', answer ->> 'state', answer ->> 'tries_left'), 'nothing')
$$;
create function pg_temp.has_facts(answer jsonb) returns boolean language sql as
  $$ select coalesce(jsonb_typeof(answer -> 'facts'), 'null') <> 'null' $$;

-- "accepted Rosa 55": the job's status, who has it and its own percent.
create function pg_temp.job(tag text) returns text language sql as $$
  select concat_ws(' ', j.status, coalesce(o.name, u.name, 'nobody'), coalesce(j.job_percent::text, 'none'))
    from jobs.jobs j
    left join identity.outside_techs o on o.user_id = j.tech_id
    left join identity.users u on u.id = j.tech_id
   where j.id = pg_temp.id(tag)
$$;
create function pg_temp.offer(job text, name text default 'Rosa') returns text language sql as $$
  select coalesce(f.answer, 'open') from dispatch.job_offers f
    left join identity.outside_techs o on o.user_id = f.tech_id
    left join identity.users u on u.id = f.tech_id
   where f.job_id = pg_temp.id(job) and coalesce(o.name, u.name) = $2
$$;
-- "works", or why it ended.
create function pg_temp.link(token text) returns text language sql as $$
  select coalesce(end_reason, 'works') from dispatch.job_links where token_hash = sha256(token::bytea)
$$;
create function pg_temp.told_taken(job text) returns int language sql as $$
  select count(*)::int from messaging.notifications
   where job_id = pg_temp.id(job) and user_id = pg_temp.id('olive') and category = 'job_taken'
$$;
-- Every row a press could change, to prove that nothing did.
create function pg_temp.rows_of(job text) returns text language sql as $$
  select concat_ws(' ', (select j::text from jobs.jobs j where j.id = pg_temp.id(job)),
    (select string_agg(o::text, ' ' order by o.id) from dispatch.job_offers o where o.job_id = pg_temp.id(job)),
    (select string_agg(l::text, ' ' order by l.id) from dispatch.job_links l where l.job_id = pg_temp.id(job)),
    (select count(*) from messaging.notifications n where n.job_id = pg_temp.id(job)))
$$;
create function pg_temp.past_end(token text) returns void language sql as $$
  update dispatch.job_links set ends_at = now() - interval '1 minute' where token_hash = sha256(token::bytea)
$$;
create function pg_temp.offer_ann(job text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select dispatch.send_offers(%L, %L, array[%L]::uuid[], null)',
           pg_temp.id('a'), pg_temp.id(job), pg_temp.id('ann')))
$$;
create function pg_temp.take_back(job text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select dispatch.take_back_job(%L, %L)', pg_temp.id('a'), pg_temp.id(job)))
$$;
create function pg_temp.cancel(job text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select jobs.cancel_job(%L, %L, ''Customer changed their mind'')',
           pg_temp.id('a'), pg_temp.id(job)))
$$;
create function pg_temp.hand_back(job text) returns text language sql as $$
  select pg_temp.value_of(format(
    'select dispatch.hand_back_as(%L, %L, (select tech_id from jobs.jobs where id = %L), ''Car broke down'')',
    pg_temp.id('a'), pg_temp.id(job), pg_temp.id(job)))
$$;

-- Accept

select pg_temp.jobs(array['open', 'opened']);
select pg_temp.send('open', 'open-1');
create temp table opened as select pg_temp.page('open-1') as answer;
select results_eq(
  $$select answer ->> 'state', (answer ->> 'business_id')::uuid = pg_temp.id('a'), answer -> 'business' ->> 'name', answer -> 'business' ->> 'phone',
           (answer -> 'facts') - 'time_zone', answer::text ~ 'Grace|Cedar|4417|1654101', answer -> 'money' from opened$$,
  $$values ('waiting', true, 'Key Pro', '+15125550100',
     '{"job_type": "Rekey", "city": "Austin", "postal_code": "78702", "starts_at": null,
       "duration_minutes": 30, "usual_minutes": 30, "tech_percent": 55, "name": "Rosa"}'::jsonb, false, 'null'::jsonb)$$,
  'Given a live link, when it opens, then it shows job type, area, time, length and share, and no customer, address, notes or price'
);

create temp table accepted as select pg_temp.accept('open-1') as answer;
select results_eq(
  $$select pg_temp.short(answer), pg_temp.has_facts(answer), pg_temp.job('open'), pg_temp.offer('open'),
           pg_temp.link('open-1'), pg_temp.told_taken('open'),
           pg_temp.value_of($q$select concat_ws(' ', cookie_hash = sha256('phone'), accepted_at = now(),
             coalesce(job_percent_before::text, 'none')) from dispatch.job_links where token_hash = sha256('open-1')$q$)
      from accepted$$,
  $$values ('taken', true, 'accepted Rosa 55', 'accepted', 'works', 1, 't t none')$$,
  'Given the right 4 digits, when Accept is pressed, then the job is accepted by that person with that share and the owner gets "job taken"'
);

select pg_temp.jobs(array['wrong', 'wrong-shared']);
select pg_temp.send('wrong', 'wrong-1'), pg_temp.send('wrong-shared', 'wrong-shared-1'), pg_temp.offer_ann('wrong-shared');
create temp table tries as
  select n, pg_temp.short(pg_temp.accept('wrong-1', 'phone', digits)) as said
    from unnest(array['0000', '1019', '9102', '1111', '2222', '9101']) with ordinality x(digits, n);
select results_eq(
  $$select array_agg(said order by n), pg_temp.link('wrong-1') from tries$$,
  $$values (array['waiting 4', 'waiting 3', 'waiting 2', 'waiting 1', 'wrong_digits', 'wrong_digits'], 'wrong_digits')$$,
  'Given wrong digits, when Accept is pressed, then the page says how many tries are left; after 5 the link stops'
);

select pg_temp.accept('wrong-shared-1', 'phone', '0000') from generate_series(1, 5);
select results_eq(
  $$select tag, pg_temp.offer(tag), pg_temp.job(tag) from unnest(array['wrong', 'wrong-shared']) with ordinality x(tag, n) order by n$$,
  $$values ('wrong', 'taken', 'new nobody none'), ('wrong-shared', 'taken', 'offered nobody none')$$,
  'Given the 5th wrong try on an unanswered link, when it is counted, then its offer closes too, and with no one else asked the job is new again'
);

create temp table lost as select pg_temp.rows_of('open') as before;
create temp table repeated as
  select pg_temp.short(pg_temp.accept('open-1')) as same, pg_temp.short(pg_temp.accept('open-1', 'phone', '0000')) as other;
select results_eq(
  $$select same, other, before = pg_temp.rows_of('open') from lost, repeated$$,
  $$values ('taken', 'taken', true)$$,
  'Given Accept was saved and its answer got lost, when it is pressed again in the same browser, then the job page shows, also with other digits'
);

select pg_temp.jobs(array['late']);
select pg_temp.send('late', 'late-1');
select pg_temp.past_end('late-1');
create temp table late as select pg_temp.rows_of('late') as before;
create temp table late_said as
  select array[pg_temp.short(pg_temp.page('late-1')), pg_temp.short(pg_temp.accept('late-1')), pg_temp.short(pg_temp.decline('late-1'))] as said;
select results_eq(
  $$select said, before = pg_temp.rows_of('late') from late, late_said$$,
  $$values (array['ran_out', 'ran_out', 'ran_out'], true)$$,
  'Given a link past its end that the timer didn''t reach yet, when it opens or Accept is pressed, then it is over and nothing changes'
);

update jobs.jobs set scheduled_at = now() - interval '1 day', urgent = false where id = pg_temp.id('open');
select dispatch.end_old_links(100);
select is(pg_temp.short(pg_temp.page('open-1', 'phone')), 'taken',
  'Given an accepted job, when its start time passes, then the page still works');

-- The business is closed for these calls only.
select pg_temp.jobs(array['shut', 'shut-taken']);
select pg_temp.send('shut', 'shut-1'), pg_temp.send('shut-taken', 'shut-taken-1');
select pg_temp.accept('shut-taken-1');
update identity.businesses set deleted_at = now() where id = pg_temp.id('a');
create temp table shut as
  select pg_temp.rows_of('shut') || pg_temp.rows_of('shut-taken') as before;
create temp table shut_said as
  select pg_temp.page('shut-1') as answer union all select pg_temp.accept('shut-1')
  union all select pg_temp.decline('shut-1') union all select pg_temp.page('shut-taken-1', 'phone')
  union all select pg_temp.accept('shut-taken-1');
create temp table shut_after as select pg_temp.rows_of('shut') || pg_temp.rows_of('shut-taken') as after;
update identity.businesses set deleted_at = null where id = pg_temp.id('a');
select results_eq(
  $$select array_agg(pg_temp.short(answer)), bool_or(answer::text ~ 'Key Pro|Rosa|Rekey|512'),
           (select before = after from shut, shut_after) from shut_said$$,
  $$values (array['ended', 'ended', 'ended', 'ended', 'ended'], false, true)$$,
  'Given a closed business, when its link opens or a button is pressed, then the link has ended, with no name, and nothing changes'
);

select pg_temp.jobs(array['logged']);
select pg_temp.send('logged', 'logged-1');
create temp table seen_log as select id from audit.log;
select pg_temp.accept('logged-1');
create temp table new_log as select * from audit.log l where not exists (select 1 from seen_log s where s.id = l.id);
select results_eq(
  $$select (select array_agg(distinct table_name order by table_name) from new_log
             where table_name in ('jobs.jobs', 'dispatch.job_links')
               and actor_user_id = (select tech_id from dispatch.job_links where token_hash = sha256('logged-1'))),
           (select count(*)::int from new_log where table_name in ('jobs.jobs', 'dispatch.job_links') and actor_user_id is null),
           (select bool_or(l::text ~ encode(sha256('phone'), 'hex') or l::text ~ encode(sha256('logged-1'), 'hex')) from new_log l),
           (select count(*)::int from platform.acting_person)$$,
  $$values (array['dispatch.job_links', 'jobs.jobs'], 0, false, 0)$$,
  'Given the accept, when the audit log is read, then the job and link rows name the tech as who did it, and no hash is readable'
);

-- Say no

select pg_temp.jobs(array['no', 'last-no', 'old-tab']);
select pg_temp.send('no', 'no-rosa'), pg_temp.send('no', 'no-sam', 'Sam'), pg_temp.send('last-no', 'last-no-1'),
       pg_temp.send('old-tab', 'old-tab-1');
create temp table no_said as select pg_temp.decline('no-rosa') as answer;
create temp table no_seen as
  select pg_temp.as_olive(format('select dispatch.job_links_of(%L, %L)', pg_temp.id('a'), pg_temp.id('no'))) -> 'links' as links;
select results_eq(
  $$select pg_temp.short(answer), pg_temp.has_facts(answer), pg_temp.offer('no'), pg_temp.job('no'),
           (select array_agg((l ->> 'name') || ' ' || (l ->> 'state') order by l ->> 'name') from no_seen, jsonb_array_elements(links) l),
           pg_temp.short(pg_temp.page('no-sam')) from no_said$$,
  $$values ('said_no', false, 'declined', 'offered nobody none', array['Rosa said_no', 'Sam waiting'], 'waiting')$$,
  'Given Not this time, when it is pressed, then the owner sees who said no and the other links still work'
);

select pg_temp.decline('last-no-1');
select is(pg_temp.job('last-no') || ', ' || pg_temp.offer('last-no'), 'new nobody none, declined',
  'Given the last one asked says no, when the owner looks, then the job needs a tech again');

create temp table no_again as select pg_temp.rows_of('last-no') as before;
create temp table no_again_said as select pg_temp.short(pg_temp.decline('last-no-1')) as said;
select results_eq(
  $$select said, before = pg_temp.rows_of('last-no') from no_again, no_again_said$$,
  $$values ('said_no', true)$$,
  'Given Not this time was saved, when it is pressed again, then the page says the same and nothing is written'
);

select pg_temp.accept('old-tab-1');
create temp table old_tab as select pg_temp.rows_of('old-tab') as before;
create temp table old_tab_said as select pg_temp.decline('old-tab-1') as answer;
select results_eq(
  $$select answer ? 'error', answer ->> 'state' = 'said_no', before = pg_temp.rows_of('old-tab'), pg_temp.job('old-tab')
      from old_tab, old_tab_said$$,
  $$values (false, false, true, 'accepted Rosa 55')$$,
  'Given an accepted job, when Not this time is pressed in an old tab, then nothing changes and the page shows the job as it is now'
);

-- One browser, new link

create temp table other_browser as
  select pg_temp.page('open-1', 'laptop') as answer union all select pg_temp.page('open-1')
  union all select pg_temp.accept('open-1', 'laptop');
select results_eq(
  $$select array_agg(pg_temp.short(answer)), bool_or(pg_temp.has_facts(answer)),
           bool_or(answer::text ~ 'Rekey|Austin|78702|Rosa|Grace|Cedar') from other_browser$$,
  $$values (array['other_browser', 'other_browser', 'other_browser'], false, false)$$,
  'Given an accepted link, when another browser opens it, then it shows no job and no customer detail'
);

select pg_temp.jobs(array['renewed']);
select pg_temp.send('renewed', 'renewed-1');
select pg_temp.accept('renewed-1');
create temp table accepted_time as select accepted_at as at from jobs.jobs where id = pg_temp.id('renewed');
select pg_temp.renew('renewed', 'renewed-1', 'renewed-2');
select results_eq(
  $$select pg_temp.short(pg_temp.page('renewed-1', 'phone')), pg_temp.short(pg_temp.accept('renewed-1')), pg_temp.job('renewed')$$,
  $$values ('replaced', 'replaced', 'accepted Rosa 55')$$,
  'Given New link, when it is made, then the old link and old browser stop, and the job keeps its status'
);

create temp table untied as
  select pg_temp.page('renewed-2') as answer union all select pg_temp.page('renewed-2', 'phone')
  union all select pg_temp.accept('renewed-2', 'laptop', '0000');
create temp table tied as select pg_temp.accept('renewed-2', 'laptop') as answer;
select results_eq(
  $$select (select array_agg(pg_temp.short(answer)) from untied),
           (select bool_or(pg_temp.has_facts(answer) or answer::text ~ 'Rekey|Austin|78702|Rosa|Grace|Cedar') from untied),
           pg_temp.short(answer), pg_temp.has_facts(answer), pg_temp.short(pg_temp.page('renewed-2', 'phone')) from tied$$,
  $$values (array['new_browser', 'new_browser', 'new_browser 4'], false, 'taken', true, 'other_browser')$$,
  'Given a new link on a taken job, when it opens, then it shows nothing of the job until the right 4 digits tie the new browser'
);

select results_eq(
  $$select pg_temp.job('renewed'), pg_temp.told_taken('renewed'),
           (select j.accepted_at = at from jobs.jobs j, accepted_time where j.id = pg_temp.id('renewed')),
           pg_temp.value_of($q$select (n.accepted_at = o.accepted_at and n.cookie_hash = sha256('laptop'))::text
             from dispatch.job_links n, dispatch.job_links o
            where n.token_hash = sha256('renewed-2') and o.token_hash = sha256('renewed-1')$q$)$$,
  $$values ('accepted Rosa 55', 1, true, 'true')$$,
  'Given that new link, when the digits are typed, then status, share and accept time stay, and no second "job taken" is sent'
);

select pg_temp.jobs(array['closed-first']);
select pg_temp.send('closed-first', 'closed-1');
select pg_temp.accept('closed-1');
select pg_temp.renew('closed-first', 'closed-1', 'closed-2');
update jobs.jobs set status = 'on_the_way' where id = pg_temp.id('closed-first');
update jobs.jobs set status = 'arrived' where id = pg_temp.id('closed-first');
update jobs.jobs set status = 'done', closed_at = now(), closed_by = tech_id
 where id = pg_temp.id('closed-first');
create temp table closed_first as
  select pg_temp.page('closed-2') as opened, pg_temp.accept('closed-2', 'laptop') as pressed;
select results_eq(
  $$select pg_temp.job('closed-first'), pg_temp.short(opened), pg_temp.short(pressed), concat(opened, pressed) ~ 'Key Pro|Rosa|Rekey' from closed_first$$,
  $$values ('done Rosa 55', 'ended', 'ended', false)$$,
  'Given a new link whose job is closed before the digits, when it opens or the digits are typed, then it has ended, with no name'
);

select pg_temp.jobs(array['locked-out']);
select pg_temp.send('locked-out', 'locked-1');
select pg_temp.accept('locked-1');
select pg_temp.renew('locked-out', 'locked-1', 'locked-2');
create temp table locked as
  select array_agg(pg_temp.short(pg_temp.accept('locked-2', 'laptop', '0000')) order by n) as said from generate_series(1, 5) n;
create temp table locked_state as
  select pg_temp.link('locked-2') as link, pg_temp.job('locked-out') as job, pg_temp.offer('locked-out') as offer;
create temp table locked_renew as select pg_temp.renew('locked-out', 'locked-2', 'locked-3') ->> 'outcome' as outcome;
select results_eq(
  $$select said, s.link, s.job, s.offer, outcome, pg_temp.link('locked-2'), pg_temp.short(pg_temp.accept('locked-3', 'laptop'))
      from locked, locked_state s, locked_renew$$,
  $$values (array['new_browser 4', 'new_browser 3', 'new_browser 2', 'new_browser 1', 'wrong_digits'], 'wrong_digits',
            'accepted Rosa 55', 'accepted', 'made', 'wrong_digits', 'taken')$$,
  'Given 5 wrong tries on that new link, when the owner looks, then the link stopped, the job is still theirs, and New link works'
);

-- stopped, ran out, given back: then the job goes to Rosa again.
select pg_temp.jobs(array['again-stopped', 'again-late', 'again-back']);
select pg_temp.send(j, j || '-1') from unnest(array['again-stopped', 'again-late', 'again-back']) j;
select pg_temp.as_olive(format('select dispatch.stop_link(%L, %L, %L)', pg_temp.id('a'), pg_temp.id('again-stopped'),
                               pg_temp.link_id('again-stopped-1')));
select pg_temp.past_end('again-late-1');
select dispatch.end_old_links(100);
select pg_temp.accept('again-back-1');
select pg_temp.hand_back('again-back');
select pg_temp.send(j, j || '-2') from unnest(array['again-stopped', 'again-late', 'again-back']) j;
create temp table again as
  select j, n, pg_temp.short(pg_temp.accept(j || '-1')) as old_said, pg_temp.short(pg_temp.accept(j || '-2')) as new_said
    from unnest(array['again-stopped', 'again-late', 'again-back']) with ordinality x(j, n);
select results_eq(
  $$select j, old_said, new_said from again order by n$$,
  $$values ('again-stopped', 'stopped', 'taken'), ('again-late', 'ran_out', 'taken'), ('again-back', 'given_back', 'taken')$$,
  'Given a link that was stopped, ran out or was given back, when the same job is sent to the same person again, then only the new link works'
);

select pg_temp.jobs(array['rights']);
select pg_temp.send('rights', 'rights-1');
select results_eq(
  $$select who, door, pg_temp.call(pg_temp.id(who), format('select dispatch.%I(%L, %L, %L, sha256(%L))', door,
             pg_temp.id('a'), pg_temp.id('rights'), pg_temp.link_id('rights-1'), who || door)) ->> 'error'
      from unnest(array['hal', 'mae']) who, unnest(array['renew_link', 'renew_link_again']) door order by 1, 2$$,
  $$values ('hal', 'renew_link', '42501'), ('hal', 'renew_link_again', '42501'),
           ('mae', 'renew_link', '42501'), ('mae', 'renew_link_again', '42501')$$,
  'Given `job.assign` without `team.manage`, or the other way round, when a new link is asked or repeated, then 403'
);

-- The share

select pg_temp.jobs(array['none-taken', 'none-given']), pg_temp.jobs(array['own-taken', 'own-given'], 35::smallint);
select pg_temp.send(j, j || '-1') from unnest(array['none-taken', 'none-given', 'own-taken', 'own-given']) j;
create temp table shares as
  select j, n, pg_temp.short(pg_temp.accept(j || '-1')) as said, pg_temp.job(j) as during
    from unnest(array['none-taken', 'none-given', 'own-taken', 'own-given']) with ordinality x(j, n);
select pg_temp.take_back('none-taken'), pg_temp.take_back('own-taken'), pg_temp.hand_back('none-given'), pg_temp.hand_back('own-given');
select results_eq(
  $$select j, during, pg_temp.job(j), pg_temp.link(j || '-1') from shares order by n$$,
  $$values ('none-taken', 'accepted Rosa 55', 'new nobody none', 'taken_back'),
           ('none-given', 'accepted Rosa 55', 'new nobody none', 'given_back'),
           ('own-taken', 'accepted Rosa 55', 'new nobody 35', 'taken_back'),
           ('own-given', 'accepted Rosa 55', 'new nobody 35', 'given_back')$$,
  'Given a job with its own percent, or none, when it is accepted by link and then taken back or given back, then the job has what it had before'
);

select pg_temp.offer_ann('none-taken'), pg_temp.offer_ann('none-given');
select pg_temp.call(pg_temp.id('ann'), format('select dispatch.accept_offer(%L, %L)', pg_temp.id('a'), pg_temp.id(j)))
  from unnest(array['none-taken', 'none-given']) j;
select results_eq(
  $$select s.said, pg_temp.job(s.j) from shares s where s.j like 'none-%' order by s.n$$,
  $$values ('taken', 'accepted Ann none'), ('taken', 'accepted Ann none')$$,
  'Given the job is taken back or given back, when an app tech takes it, then they get their own share, not the outside tech''s'
);

select pg_temp.jobs(array['gone-back', 'gone-canceled', 'gone-early']);
select pg_temp.send(j, j || '-1') from unnest(array['gone-back', 'gone-canceled', 'gone-early']) j;
select pg_temp.accept(j || '-1') from unnest(array['gone-back', 'gone-canceled']) j;
select pg_temp.take_back('gone-back'), pg_temp.cancel('gone-canceled'), pg_temp.cancel('gone-early');
create temp table gone as
  select j, n, pg_temp.rows_of(j) as before from unnest(array['gone-back', 'gone-canceled', 'gone-early']) with ordinality x(j, n);
create temp table gone_said as
  select j, n, pg_temp.page(j || '-1', 'phone') as opened, pg_temp.accept(j || '-1') as accepted, pg_temp.decline(j || '-1') as declined
    from gone;
select results_eq(
  $$select j, array[pg_temp.short(opened), pg_temp.short(accepted), pg_temp.short(declined)], (opened ->> 'was_taken')::boolean,
           concat(opened, accepted, declined) ~ 'Rekey|Austin|78702|Rosa|Grace|Cedar', before = pg_temp.rows_of(j)
      from gone join gone_said using (j, n) order by n$$,
  $$values ('gone-back', array['taken_back', 'taken_back', 'taken_back'], true, false, true),
           ('gone-canceled', array['canceled', 'canceled', 'canceled'], true, false, true),
           ('gone-early', array['canceled', 'canceled', 'canceled'], false, false, true)$$,
  'Given the owner takes the job back or cancels it, when the page loads or a button is pressed, then nothing changes and no customer detail shows'
);

-- new, tied, stopped: a new link after Accept, its digits not typed, typed, or wrong 5 times. changed: the owner set 60.
select pg_temp.jobs(array['before-new', 'before-tied', 'before-changed', 'before-stopped'], 35::smallint);
select pg_temp.send(j, j || '-1') from unnest(array['before-new', 'before-tied', 'before-changed', 'before-stopped']) j;
create temp table before_said as
  select array_agg(pg_temp.short(pg_temp.accept(j || '-1'))) as said
    from unnest(array['before-new', 'before-tied', 'before-changed', 'before-stopped']) j;
select pg_temp.renew(j, j || '-1', j || '-2') from unnest(array['before-new', 'before-tied', 'before-stopped']) j;
select pg_temp.accept('before-tied-2', 'laptop');
select pg_temp.accept('before-stopped-2', 'laptop', '0000') from generate_series(1, 5);
select pg_temp.as_olive(format('select jobs.set_job_percent(%L, %L, 60::smallint)', pg_temp.id('a'), pg_temp.id('before-changed')));
select pg_temp.take_back(j) from unnest(array['before-new', 'before-tied', 'before-changed', 'before-stopped']) j;
select results_eq(
  $$select said, (select array_agg(pg_temp.job(j)) from unnest(array['before-new', 'before-tied', 'before-changed', 'before-stopped']) j)
      from before_said$$,
  $$values (array_fill('taken'::text, array[4]), array_fill('new nobody 35'::text, array[4]))$$,
  'Given a new link was made after Accept, or the owner changed the share, when the job is taken back, then the job still has what it had before Accept'
);

-- Each step: what the page keeps saying, and what a second Accept answers.
select pg_temp.jobs(array['now'], 35::smallint), pg_temp.send('now', 'now-1');
create temp table now_said (n int, step text, answer jsonb);
insert into now_said values (1, 'waiting', pg_temp.page('now-1', 'phone')), (2, 'accept', pg_temp.accept('now-1'));
select pg_temp.as_olive(format('select jobs.set_job_percent(%L, %L, 60::smallint)', pg_temp.id('a'), pg_temp.id('now')));
insert into now_said values (3, 'changed', pg_temp.page('now-1', 'phone')), (4, 'accept again', pg_temp.accept('now-1'));
select pg_temp.as_olive(format('select jobs.set_job_percent(%L, %L, 0::smallint)', pg_temp.id('a'), pg_temp.id('now')));
insert into now_said values (5, 'nothing', pg_temp.page('now-1', 'phone'));
select pg_temp.as_olive(format('select jobs.set_job_percent(%L, %L, null)', pg_temp.id('a'), pg_temp.id('now')));
update identity.outside_techs set tech_percent = 50 where user_id =
  (select tech_id from jobs.jobs where id = pg_temp.id('now'));
insert into now_said values (6, 'cleared', pg_temp.page('now-1', 'phone'));
update jobs.job_types set tech_percent = 25 where id = pg_temp.id('type');
insert into now_said values (7, 'cleared, type has one', pg_temp.page('now-1', 'phone'));
update jobs.job_types set tech_percent = null where id = pg_temp.id('type');
select results_eq(
  $$select step, answer ->> 'state', (answer -> 'facts' ->> 'tech_percent')::int from now_said order by n$$,
  $$values ('waiting', 'waiting', 55), ('accept', 'taken', 55), ('changed', 'taken', 60), ('accept again', 'taken', 60),
           ('nothing', 'taken', 0), ('cleared', 'taken', 50), ('cleared, type has one', 'taken', 25)$$,
  'Given the owner changed the share after Accept, or cleared it, when the page loads or Accept is pressed again, then it shows the percent the job has now, or the one a close would use; before Accept it shows the link''s'
);

-- Rules around it

create temp table page_doors (n int, name text, statement text);
insert into page_doors values
  (1, 'job_link_page', 'select dispatch.job_link_page(sha256(''x''), null)'),
  (2, 'accept_job_link', 'select dispatch.accept_job_link(sha256(''x''), sha256(''y''), ''9101'')'),
  (3, 'decline_job_link', 'select dispatch.decline_job_link(sha256(''x''))'),
  -- B663: the two of a link for anyone.
  (4, 'ask_for_job', 'select dispatch.ask_for_job(sha256(''x''), sha256(''y''), ''Sam'', ''+15556549109'')'),
  (5, 'withdraw_ask', 'select dispatch.withdraw_ask(sha256(''x''), sha256(''y''))');
select results_eq(
  $$select name, pg_temp.call(pg_temp.id('olive'), statement) ->> 'error', pg_temp.short(pg_temp.call(null, statement)),
           pg_temp.call(null, replace(statement, 'sha256(''x'')', '''short''::bytea')) ->> 'error' from page_doors order by n$$,
  $$select name, '42501', 'not_found', '22023' from page_doors order by n$$,
  'Given a signed-in caller, when they reach a page function in the database, then it refuses (42501); with no caller it answers, and refuses a hash that isn''t 32 bytes'
);

select results_eq(
  $$select as_role, name, pg_temp.call(null, statement, as_role) ->> 'error'
      from (select 1 as part, n, 'authenticated' as as_role, name, statement from page_doors
            union all select 2, n, r, name, statement
              from unnest(array['authenticated', 'jovi_api']) r,
                   (values (1, 'link_view', 'select dispatch.link_view(null::dispatch.job_links, null)'),
                           (2, 'swap_job_percent', format('select to_jsonb(jobs.swap_job_percent(%1$L, %1$L, 40::smallint))', pg_temp.id('a'))),
                           (3, 'percent_now', format('select to_jsonb(jobs.percent_now(%1$L, %1$L))', pg_temp.id('a')))
                   ) c(n, name, statement)) f
     order by part, as_role, n$$,
  $$values ('authenticated', 'job_link_page', '42501'), ('authenticated', 'accept_job_link', '42501'),
           ('authenticated', 'decline_job_link', '42501'), ('authenticated', 'ask_for_job', '42501'),
           ('authenticated', 'withdraw_ask', '42501'), ('authenticated', 'link_view', '42501'),
           ('authenticated', 'swap_job_percent', '42501'), ('authenticated', 'percent_now', '42501'),
           ('jovi_api', 'link_view', '42501'), ('jovi_api', 'swap_job_percent', '42501'),
           ('jovi_api', 'percent_now', '42501')$$,
  'Given `authenticated`, or `jovi_api` on a core, when they call it, then 42501'
);

-- B661: the job was put in another business from this page.
insert into auth.users (id, phone, phone_confirmed_at) values (pg_temp.id('bea'), '+15556540199', now());
insert into identity.users (id, phone, name) values (pg_temp.id('bea'), '+15556540199', 'Bea');
insert into identity.businesses (id, name, phone, time_zone, default_tech_percent) values
  (pg_temp.id('b'), 'North Key', '+15125550200', 'America/Chicago', 45);
insert into identity.roles (id, business_id, key, name) values (pg_temp.id('b owner'), pg_temp.id('b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('b'), pg_temp.id('b owner'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('b'), pg_temp.id('bea'), pg_temp.id('b owner'));
select pg_temp.jobs(array['passed']);
select pg_temp.send('passed', 'passed-1');
select pg_temp.accept('passed-1');
select pg_temp.call(null, 'select dispatch.make_pass_code(sha256(''passed-1''), sha256(''phone''), sha256(''passed-code''))');
select pg_temp.call(pg_temp.id('bea'), format('select dispatch.take_pass(%L, sha256(''passed-code''))', pg_temp.id('b')));
create temp table passed_before as select pg_temp.rows_of('passed') as before;
create temp table passed_said as
  select 1 as n, pg_temp.page('passed-1', 'phone') as answer
  union all select 2, pg_temp.accept('passed-1')
  union all select 3, pg_temp.call(null, 'select dispatch.move_job_link(sha256(''passed-1''), sha256(''phone''), ''on_the_way'')')
  union all select 4, pg_temp.call(null, 'select dispatch.give_back_job_link(sha256(''passed-1''), sha256(''phone''), ''Car'')')
  union all select 5, pg_temp.page('passed-1', 'laptop');
select results_eq(
  $$select (select array_agg(pg_temp.short(answer) order by n) from passed_said),
           (select bool_and(answer::text ~ 'North Key') from passed_said where n < 5),
           (select bool_or(answer::text ~ 'North Key') from passed_said where n = 5),
           (select bool_or(pg_temp.has_facts(answer) or coalesce(jsonb_typeof(answer -> 'job'), 'null') <> 'null'
                     or coalesce(jsonb_typeof(answer -> 'money'), 'null') <> 'null'
                     or answer::text ~ 'Grace|Cedar|4417|1654101|Rekey|Austin') from passed_said),
           before = pg_temp.rows_of('passed') from passed_before$$,
  $$values (array['in_business', 'in_business', 'in_business', 'in_business', 'other_browser'], true, false, false, true)$$,
  'Given that, when the link page opens again, then it says where the job is and shows no customer detail'
);

select * from finish();
rollback;
