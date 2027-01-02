-- B663 part a: a link for anyone, in the database. Spec:
-- agent-os/specs/2026-12-25-2200-job-by-link/b663.md ("Database"). Routes and the list:
-- open-links.routes.db.test.ts. Pages: open-link.page.db.test.ts and open-link.page.test.ts. Two calls
-- at once: open-links.repo.db.test.ts. The page's doors with a caller or a short hash: job_link_page.sql.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b663 open ' || name)::uuid $$;

-- Key Pro: Olive (owner), Ann (tech), Hal (assigns jobs only), Mae (manages the team only).
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(who), '+1555663010' || n, now()
    from unnest(array['olive', 'ann', 'hal', 'mae']) with ordinality x(who, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(who), '+1555663010' || n, initcap(who)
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
  (pg_temp.id('cust'), pg_temp.id('a'), '+15551663101', 'Grace', '7 Cedar Ct', 1);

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

create function pg_temp.run(statement text) returns void language plpgsql as $$
begin
  execute statement;
exception when others then
  null;
end
$$;

-- Business b: Bea owns it.
insert into auth.users (id, phone, phone_confirmed_at) values (pg_temp.id('bea'), '+15556630199', now());
insert into identity.users (id, phone, name) values (pg_temp.id('bea'), '+15556630199', 'Bea');
insert into identity.businesses (id, name, phone, time_zone, default_tech_percent) values
  (pg_temp.id('b'), 'North Key', '+15125550200', 'America/Chicago', 45);
insert into identity.roles (id, business_id, key, name) values (pg_temp.id('b owner'), pg_temp.id('b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('b'), pg_temp.id('b owner'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('b'), pg_temp.id('bea'), pg_temp.id('b owner'));

-- The owner's doors.
create function pg_temp.make(job text, token text, percent int default 55) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select dispatch.make_open_link(%L, %L, %L::smallint, sha256(%L))',
    pg_temp.id('a'), pg_temp.id(job), percent, token))
$$;
create function pg_temp.stop(job text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select dispatch.stop_open_link(%L, %L)', pg_temp.id('a'), pg_temp.id(job)))
$$;
create function pg_temp.asks(job text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select dispatch.job_asks(%L, %L)', pg_temp.id('a'), pg_temp.id(job)))
$$;
-- The list as the owner reads it: "Sam +15556639001 new", or "error 42883".
create function pg_temp.listed(job text) returns text language sql as $$
  select coalesce('error ' || (answer ->> 'error'),
    (select string_agg(concat_ws(' ', a ->> 'name', a ->> 'phone', a ->> 'who', a ->> 'saved_name'), ', '
                       order by a ->> 'phone') from jsonb_array_elements(answer -> 'asks') a), 'nobody')
    from pg_temp.asks(job) answer
$$;
create function pg_temp.remove(job text, phone text) returns void language sql as $$
  select pg_temp.as_olive(format('select to_jsonb(dispatch.remove_ask(%L, %L, %L))', pg_temp.id('a'), pg_temp.id(job), a ->> 'id'))
    from jsonb_array_elements(pg_temp.asks(job) -> 'asks') a where a ->> 'phone' = phone
$$;

-- The page's doors, with no caller.
create function pg_temp.page(token text, browser text default null) returns jsonb language sql as $$
  select pg_temp.call(null, format('select dispatch.job_link_page(sha256(%L), sha256(%L))', token, browser))
$$;
create function pg_temp.ask(token text, browser text, phone text default '+15556639001', name text default 'Sam')
returns jsonb language sql as $$
  select pg_temp.call(null, format('select dispatch.ask_for_job(sha256(%L), sha256(%L), %L, %L)', token, browser, name, phone))
$$;
create function pg_temp.withdraw(token text, browser text) returns jsonb language sql as $$
  select pg_temp.call(null, format('select dispatch.withdraw_ask(sha256(%L), sha256(%L))', token, browser))
$$;
-- "open", "asked", or "error 42883".
create function pg_temp.short(answer jsonb) returns text language sql as $$
  select coalesce('error ' || (answer ->> 'error'), answer ->> 'state', answer ->> 'outcome', 'nothing')
$$;

-- The newest open link of a job: how it ended, and its end.
create function pg_temp.link(job text) returns text language sql as $$
  select pg_temp.value_of(format(
    $q$select concat_ws(' ', coalesce(l.end_reason, 'works'),
         case when l.ends_at = now() + interval '2 hours' then '2 hours'
              when l.ends_at = jobs.start_of(l.business_id, l.job_id) then 'start' else 'other' end)
       from dispatch.open_links l where l.job_id = %L order by l.id desc limit 1$q$, pg_temp.id(job)))
$$;
create function pg_temp.end_of(job text) returns text language sql as
  $$ select split_part(pg_temp.link(job), ' ', 1) $$;
create function pg_temp.asks_saved(job text) returns text language sql as $$
  select pg_temp.value_of(format('select count(*) from dispatch.link_asks k join dispatch.open_links l on l.id = k.open_link_id
                                   where l.job_id = %L', pg_temp.id(job)))
$$;
create function pg_temp.past_end(job text) returns void language sql as $$
  select pg_temp.run(format('update dispatch.open_links set ends_at = now() - interval ''1 minute'' where job_id = %L', pg_temp.id(job)))
$$;
-- Every row a press could change, to prove that nothing did.
create function pg_temp.rows_of(job text) returns text language sql as $$
  select concat_ws(' ', (select j::text from jobs.jobs j where j.id = pg_temp.id(job)),
    (select count(*) from dispatch.job_offers o where o.job_id = pg_temp.id(job)),
    (select count(*) from dispatch.job_links l where l.job_id = pg_temp.id(job)),
    (select count(*) from jobs.job_events e where e.job_id = pg_temp.id(job)),
    (select count(*) from messaging.notifications n where n.job_id = pg_temp.id(job)),
    pg_temp.value_of(format('select string_agg(l::text, '' '' order by l.id) from dispatch.open_links l where l.job_id = %L', pg_temp.id(job))),
    pg_temp.value_of(format('select string_agg(k::text, '' '' order by k.id) from dispatch.link_asks k
      join dispatch.open_links l on l.id = k.open_link_id where l.job_id = %L', pg_temp.id(job))))
$$;

-- What the office does.
create function pg_temp.offer_ann(job text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select dispatch.send_offers(%L, %L, array[%L]::uuid[], null)',
           pg_temp.id('a'), pg_temp.id(job), pg_temp.id('ann')))
$$;
create function pg_temp.ann_accepts(job text) returns jsonb language sql as $$
  select pg_temp.call(pg_temp.id('ann'), format('select dispatch.accept_offer(%L, %L)', pg_temp.id('a'), pg_temp.id(job)))
$$;
create function pg_temp.assign_ann(job text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select dispatch.assign_job(%L, %L, %L, true)', pg_temp.id('a'), pg_temp.id(job), pg_temp.id('ann')))
$$;
create function pg_temp.send_rosa(job text, phone text default '+15556639101') returns jsonb language sql as $$
  select pg_temp.as_olive(format('select to_jsonb(dispatch.send_link(%L, %L, null, ''Rosa'', %L, 50::smallint, sha256(%L)))',
    pg_temp.id('a'), pg_temp.id(job), phone, job || '-rosa'))
$$;

-- When it ends

select pg_temp.jobs(array['later', 'two', 'now', 'past', 'soon']);
update jobs.jobs j set scheduled_at = x.at, urgent = false
  from (values ('later', now() + interval '1 day'), ('two', now() + interval '2 hours'),
               ('past', now() - interval '1 day'), ('soon', now() + interval '30 minutes')) x(tag, at)
 where j.id = pg_temp.id(x.tag);
select pg_temp.make(j, j || '-1') from unnest(array['later', 'two', 'now', 'past', 'soon']) j;
create temp table ends as
  select j, n, pg_temp.link(j) as link from unnest(array['later', 'two', 'now', 'past', 'soon']) with ordinality x(j, n);
select pg_temp.as_olive(format('select jobs.edit_job(%L, %L, %L)', pg_temp.id('a'), pg_temp.id('later'),
         jsonb_build_object('scheduled_at', now() + interval '3 days')));
insert into ends values ('moved away', 6, pg_temp.link('later'));
select pg_temp.as_olive(format('select jobs.edit_job(%L, %L, %L)', pg_temp.id('a'), pg_temp.id('later'),
         jsonb_build_object('scheduled_at', now() + interval '10 minutes')));
insert into ends values ('moved near', 7, pg_temp.link('later'));
select results_eq(
  $$select j, link from ends order by n$$,
  $$values ('later', 'works start'), ('two', 'works 2 hours'), ('now', 'works 2 hours'), ('past', 'works 2 hours'),
           ('soon', 'works 2 hours'), ('moved away', 'works start'), ('moved near', 'works 2 hours')$$,
  'Given a job 2 hours away or more, when the link is made, then it ends at the job''s start, else in 2 hours; a new time moves it, as a personal one'
);

-- closed: no door closes a job that nobody has, so the event of one is written by hand.
select pg_temp.jobs(array['app', 'by-link', 'assigned', 'canceled', 'closed']);
select pg_temp.make(j, j || '-1') from unnest(array['app', 'by-link', 'assigned', 'canceled', 'closed']) j;
select pg_temp.offer_ann('app'), pg_temp.send_rosa('by-link');
create temp table asked_already as
  select j, n, pg_temp.end_of(j) as before from unnest(array['app', 'by-link', 'assigned', 'canceled', 'closed']) with ordinality x(j, n);
select pg_temp.ann_accepts('app');
select pg_temp.call(null, 'select dispatch.accept_job_link(sha256(''by-link-rosa''), sha256(''rosa''), ''9101'')');
select pg_temp.assign_ann('assigned');
select pg_temp.as_olive(format('select jobs.cancel_job(%L, %L, ''Customer changed their mind'')', pg_temp.id('a'), pg_temp.id('canceled')));
insert into jobs.job_events (business_id, job_id, from_status, to_status)
  values (pg_temp.id('a'), pg_temp.id('closed'), 'new', 'done');
-- All in this one transaction: the link is over as soon as the call returns.
create temp table over_now as select j, pg_temp.end_of(j) as after from asked_already;
select pg_temp.as_olive(format('select dispatch.take_back_job(%L, %L)', pg_temp.id('a'), pg_temp.id(j)))
  from unnest(array['app', 'by-link', 'assigned']) j;
select results_eq(
  $$select j, before, after, pg_temp.end_of(j), (select status from jobs.jobs where id = pg_temp.id(j)), pg_temp.short(pg_temp.page(j || '-1'))
      from asked_already join over_now using (j) order by n$$,
  $$values ('app', 'works', 'someone_else', 'someone_else', 'new', 'someone_else'),
           ('by-link', 'works', 'someone_else', 'someone_else', 'new', 'someone_else'),
           ('assigned', 'works', 'someone_else', 'someone_else', 'new', 'someone_else'),
           ('canceled', 'works', 'canceled', 'canceled', 'canceled', 'canceled'),
           ('closed', 'works', 'someone_else', 'someone_else', 'new', 'someone_else')$$,
  'Given an open link, when the job is accepted in the app or by a personal link, assigned, done or canceled, then it is over in the same transaction, for good, also when the job is taken back later'
);

select pg_temp.jobs(array['stopped']);
select pg_temp.make('stopped', 'stopped-1'), pg_temp.ask('stopped-1', 'sam');
select pg_temp.stop('stopped');
create temp table stopped_said as select pg_temp.short(pg_temp.page('stopped-1', 'sam')) as before;
select pg_temp.assign_ann('stopped');
select results_eq(
  $$select before, pg_temp.short(pg_temp.page('stopped-1', 'sam')), pg_temp.short(pg_temp.ask('stopped-1', 'sam')) from stopped_said$$,
  $$values ('asked', 'someone_else', 'someone_else')$$,
  'Given a stopped link with people on it, when somebody gets the job, then they see "Someone else took this job"'
);

select pg_temp.jobs(array['late']);
select pg_temp.make('late', 'late-1'), pg_temp.ask('late-1', 'sam');
select pg_temp.past_end('late');
create temp table late as select pg_temp.rows_of('late') as before;
create temp table late_said as
  select array[pg_temp.short(pg_temp.page('late-1')), pg_temp.short(pg_temp.ask('late-1', 'ray', '+15556639002')),
               pg_temp.short(pg_temp.page('late-1', 'sam'))] as said;
select results_eq(
  $$select said, before = pg_temp.rows_of('late'), pg_temp.asks_saved('late') from late, late_said$$,
  $$values (array['ran_out', 'ran_out', 'ran_out'], true, '1')$$,
  'Given a link past its end that the timer didn''t reach, when anyone asks, then nothing is saved and the page says it ended'
);

-- The page and the ask

select pg_temp.jobs(array['open']);
select pg_temp.make('open', 'open-1');
create temp table before_open as select pg_temp.rows_of('open') as before;
create temp table opened as select pg_temp.page('open-1', 'sam') as answer;
select results_eq(
  $$select answer ->> 'state', (answer ->> 'business_id')::uuid = pg_temp.id('a'), answer -> 'business' ->> 'name',
           nullif(answer -> 'facts', 'null') - 'time_zone', answer::text ~ 'Grace|Cedar|4417|1663101',
           concat(answer -> 'job', answer -> 'money', answer -> 'in_business'), before = pg_temp.rows_of('open') from opened, before_open$$,
  $$values ('open', true, 'Key Pro',
     '{"job_type": "Rekey", "city": "Austin", "postal_code": "78702", "starts_at": null,
       "duration_minutes": 30, "usual_minutes": 30, "tech_percent": 55, "name": null}'::jsonb, false, 'nullnullnull', true)$$,
  'Given an open link, when it opens, then it asks for a name and phone, has no Accept, and shows no customer, address, notes or price, and nothing in the database changed'
);

select pg_temp.jobs(array['wanted']);
select pg_temp.make('wanted', 'wanted-1');
create temp table wanted as select pg_temp.ask('wanted-1', 'sam') as answer;
select results_eq(
  $$select pg_temp.short(answer), answer -> 'facts' ->> 'name', pg_temp.listed('wanted'), j.status, j.tech_id,
           (select count(*)::int from dispatch.job_offers o where o.job_id = j.id)
      from wanted, jobs.jobs j where j.id = pg_temp.id('wanted')$$,
  $$values ('asked', 'Sam', 'Sam +15556639001 new', 'new', null::uuid, 0)$$,
  'Given I want this job, when it is pressed, then the owner sees the name and number, and the job still needs a tech'
);

-- Rosa is saved with 9101 by the link above; Ann is a member. Everybody types the same name.
select pg_temp.jobs(array['same']);
select pg_temp.make('same', 'same-1');
create temp table same_said as
  select kind, n, pg_temp.ask('same-1', kind, phone, 'Lee') as pressed
    from (values (1, 'new', '+15556639003'), (2, 'saved', '+15556639101'), (3, 'member', '+15556630102'),
                 (4, 'repeated', '+15556639003')) x(n, kind, phone);
select results_eq(
  $$select count(distinct pressed)::int, count(distinct pg_temp.page('same-1', kind))::int, min(pg_temp.short(pressed)),
           bool_and(pressed = pg_temp.page('same-1', kind)), pg_temp.asks_saved('same') from same_said$$,
  $$values (1, 1, 'asked', true, '4')$$,
  'Given a new, a saved, a member''s and a repeated number, when each asks, then the page answers the same, now and when it loads again'
);

select pg_temp.jobs(array['named']);
select pg_temp.make('named', 'named-1');
select pg_temp.ask('named-1', 'other phone', '+15556639004', 'Rosa'), pg_temp.ask('named-1', 'their phone', '+15556639101', 'Rosie');
select is(pg_temp.listed('named'), 'Rosa +15556639004 new, Rosie +15556639101 saved Rosa',
  'Given a saved person''s name typed with another phone, when the owner looks, then it says "New number"');

-- full: 19 people, then one from a browser that asked, one more, and one too many.
select pg_temp.jobs(array['full']);
select pg_temp.make('full', 'full-1');
select pg_temp.ask('full-1', 'b' || n, '+1555663' || (8000 + n)) from generate_series(1, 19) n;
create temp table full_said as
  select 1 as n, pg_temp.short(pg_temp.ask('full-1', 'b1', '+15556639005')) as said, pg_temp.asks_saved('full') as saved
  union all select 2, pg_temp.short(pg_temp.ask('full-1', 'same phone', '+15556638001')), null
  union all select 3, pg_temp.short(pg_temp.ask('full-1', 'too late', '+15556639005')), null
  union all select 4, pg_temp.short(pg_temp.ask('full-1', 'b2', '+15556639005')), null;
select results_eq(
  $$select array_agg(said order by n), pg_temp.asks_saved('full'), jsonb_array_length(pg_temp.asks('full') -> 'asks'),
           position('9005' in pg_temp.listed('full')) from full_said$$,
  $$values (array['asked', 'asked', 'full', 'asked'], '20', 19, 0)$$,
  'Given 20 asks, or a second ask from the same browser or phone, when it is sent, then no new person is added'
);

select pg_temp.jobs(array['counted']);
select pg_temp.make('counted', 'counted-1');
select pg_temp.ask('counted-1', 'b' || n, '+1555663' || (8000 + n)) from generate_series(1, 20) n;
select pg_temp.withdraw('counted-1', 'b1'), pg_temp.remove('counted', '+15556638002');
select results_eq(
  $$select jsonb_array_length(pg_temp.asks('counted') -> 'asks'), pg_temp.short(pg_temp.ask('counted-1', 'one more', '+15556639005')),
           pg_temp.asks_saved('counted'), pg_temp.short(pg_temp.page('counted-1', 'b2'))$$,
  $$values (18, 'full', '20', 'asked')$$,
  'Given a withdrawn or removed ask, when the 20 are counted, then it counts'
);

select pg_temp.jobs(array['quit']);
select pg_temp.make('quit', 'quit-1'), pg_temp.ask('quit-1', 'sam');
create temp table quit as select pg_temp.listed('quit') as listed, pg_temp.short(pg_temp.withdraw('quit-1', 'sam')) as first;
create temp table quit_rows as select pg_temp.rows_of('quit') as before;
create temp table quit_again as
  select pg_temp.short(pg_temp.withdraw('quit-1', 'sam')) as again, pg_temp.short(pg_temp.ask('quit-1', 'sam')) as asked_again;
select results_eq(
  $$select listed, first, pg_temp.listed('quit'), again, asked_again, before = pg_temp.rows_of('quit') from quit, quit_rows, quit_again$$,
  $$values ('Sam +15556639001 new', 'withdrawn', 'nobody', 'withdrawn', 'withdrawn', true)$$,
  'Given I don''t want it any more, when it is pressed, then the owner''s list has them no more, and the same press again changes nothing'
);

select pg_temp.jobs(array['other']);
select pg_temp.make('other', 'other-1'), pg_temp.ask('other-1', 'sam');
create temp table other_rows as select pg_temp.rows_of('other') as before;
create temp table other_said as
  select pg_temp.page('other-1', 'laptop') as opened, pg_temp.withdraw('other-1', 'laptop') as pressed, pg_temp.page('other-1') as bare;
select results_eq(
  $$select pg_temp.short(opened), pg_temp.short(pressed), pg_temp.short(bare), concat(opened, pressed, bare) ~ 'Sam|9001', before = pg_temp.rows_of('other')
      from other_said, other_rows$$,
  $$values ('open', 'open', 'open', false, true)$$,
  'Given another browser, when it opens the link, then it sees the form and nothing of who asked'
);

select pg_temp.jobs(array['doors']);
select pg_temp.make('doors', 'doors-1'), pg_temp.ask('doors-1', 'sam');
create temp table doors_rows as select pg_temp.rows_of('doors') as before;
create temp table doors_said as
  select pg_temp.call(null, format('select dispatch.%s', call)) as answer
    from unnest(array['accept_job_link(sha256(''doors-1''), sha256(''sam''), ''9001'')', 'decline_job_link(sha256(''doors-1''))',
                      'move_job_link(sha256(''doors-1''), sha256(''sam''), ''on_the_way'')',
                      'give_back_job_link(sha256(''doors-1''), sha256(''sam''), ''Car'')',
                      'close_view_job_link(sha256(''doors-1''), sha256(''sam''))']) call;
select results_eq(
  $$select pg_temp.short(pg_temp.page('doors-1', 'sam')), before = pg_temp.rows_of('doors'),
           (select bool_or(answer ? 'error' or answer::text ~ 'Rekey|Austin|78702|Grace|Cedar|4417|1663101') from doors_said) from doors_rows$$,
  $$values ('asked', true, false)$$,
  'Given an open link''s token at accept, decline, status, give back or close, when it is sent, then nothing changes and no job detail shows'
);

-- Names go away. 168 hours: a day can have 23.

select pg_temp.jobs(array['taken-old', 'taken-young', 'ended-old', 'ended-young', 'ran-out']);
select pg_temp.make(j, j || '-1'), pg_temp.ask(j || '-1', 'sam')
  from unnest(array['taken-old', 'taken-young', 'ended-old', 'ended-young', 'ran-out']) j;
select pg_temp.assign_ann(j) from unnest(array['taken-old', 'taken-young']) j;
select pg_temp.stop(j) from unnest(array['ended-old', 'ended-young']) j;
select pg_temp.run(format('update dispatch.open_links set ended_at = now() - interval ''168 hours'' + %L::interval where job_id = %L', less, pg_temp.id(j)))
  from (values ('taken-old', '0'), ('taken-young', '1 second'), ('ended-old', '0'), ('ended-young', '1 second')) x(j, less);
select pg_temp.past_end('ran-out');
select pg_temp.run('select dispatch.tidy_open_links(100)');
select results_eq(
  $$select j, pg_temp.end_of(j), pg_temp.asks_saved(j), (select schedule from cron.job where command like '%dispatch.tidy_open_links(%')
      from unnest(array['taken-old', 'taken-young', 'ended-old', 'ended-young', 'ran-out']) with ordinality x(j, n) order by n$$,
  $$values ('taken-old', 'someone_else', '0', '*/10 * * * *'), ('taken-young', 'someone_else', '1', '*/10 * * * *'),
           ('ended-old', 'stopped', '0', '*/10 * * * *'), ('ended-young', 'stopped', '1', '*/10 * * * *'),
           ('ran-out', 'ran_out', '1', '*/10 * * * *')$$,
  'Given 7 days after the job was taken or the link ended, when the clean-up runs, then its names and phones are gone; one second before, they are there'
);

-- Otis is saved in a, and asks there and in b with the same phone. The copy is from before the remove.
select pg_temp.jobs(array['otis', 'otis-old']);
select pg_temp.send_rosa('otis-old', '+15556639201');
create temp table otis as select user_id as person from identity.outside_techs where phone = '+15556639201';
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('b type'), pg_temp.id('b'), 'rekey', 'Rekey', 'key', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('b cust'), pg_temp.id('b'), '+15551663102', 'Hugo', '8 Cedar Ct', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, urgent) values
  (pg_temp.id('b job'), pg_temp.id('b'), pg_temp.id('b cust'), pg_temp.id('b type'), '8 Cedar Ct', pg_temp.id('bea'), true);
select pg_temp.call(pg_temp.id('bea'), format('select dispatch.make_open_link(%L, %L, 50::smallint, sha256(''b-1''))', pg_temp.id('b'), pg_temp.id('b job')));
select pg_temp.make('otis', 'otis-1');
select pg_temp.ask('otis-1', 'otis', '+15556639201', 'Otis'), pg_temp.ask('otis-1', 'sam'), pg_temp.ask('b-1', 'otis', '+15556639201', 'Otis');
create temp table otis_steps (n int, step text, a text, b text);
insert into otis_steps values (1, 'asked', pg_temp.listed('otis'), pg_temp.asks_saved('b job'));
select pg_temp.as_olive(format('select to_jsonb(identity.remove_outside_tech(%L, %L))', pg_temp.id('a'), person)) from otis;
insert into otis_steps values (2, 'removed', pg_temp.listed('otis'), pg_temp.asks_saved('b job'));
set local session_replication_role = replica;
update identity.outside_techs set name = 'Otis', phone = '+15556639201', deleted_at = null where user_id = (select person from otis);
update identity.users set deleted_at = null where id = (select person from otis);
select pg_temp.run(format($q$insert into dispatch.link_asks (business_id, open_link_id, name, phone, cookie_hash)
  select l.business_id, l.id, 'Otis', '+15556639201', sha256('otis') from dispatch.open_links l where l.job_id = %L$q$, pg_temp.id('otis')));
set local session_replication_role = origin;
insert into otis_steps values (3, 'older copy', null, pg_temp.asks_saved('otis'));
select platform.re_erase();
insert into otis_steps values (4, 'replayed', pg_temp.listed('otis'), pg_temp.asks_saved('b job'));
select results_eq(
  $$select step, a, b from otis_steps order by n$$,
  $$values ('asked', 'Sam +15556639001 new, Otis +15556639201 saved Rosa', '1'), ('removed', 'Sam +15556639001 new', '1'),
           ('older copy', null, '2'), ('replayed', 'Sam +15556639001 new', '1')$$,
  'Given an outside tech with that phone, when they are removed, then their asks in this business are gone, also in the replay after a restore'
);

select pg_temp.jobs(array['audited']);
select pg_temp.make('audited', 'audited-1'), pg_temp.ask('audited-1', 'audited-browser', '+15556639301', 'Quincy');
select pg_temp.withdraw('audited-1', 'audited-browser');
select results_eq(
  $$select array_agg(distinct table_name order by table_name),
           bool_or(l::text ~ 'Quincy|6639301' or position(encode(sha256('audited-1'), 'hex') in l::text) > 0
                   or position(encode(sha256('audited-browser'), 'hex') in l::text) > 0)
      from audit.log l where l.business_id = pg_temp.id('a') and l.table_name in ('dispatch.open_links', 'dispatch.link_asks')$$,
  $$values (array['dispatch.link_asks', 'dispatch.open_links'], false)$$,
  'Given an ask, when the audit log is read, then no name, phone or hash is readable'
);

-- Permissions. The rights are read live: hal assigns only, mae manages the team only.

select pg_temp.jobs(array['rights']);
select pg_temp.make('rights', 'rights-1'), pg_temp.ask('rights-1', 'sam');
create temp table rights_link as
  select pg_temp.value_of(format('select id from dispatch.open_links where job_id = %L', pg_temp.id('rights'))) as link,
         coalesce(pg_temp.asks('rights') -> 'asks' -> 0 ->> 'id', pg_temp.id('no ask')::text) as ask;
create function pg_temp.owner_door(who text, door text, business text) returns text language sql as $$
  select pg_temp.short(pg_temp.call(pg_temp.id(who), format('select to_jsonb(dispatch.%s)', case door
    when 'make' then format('make_open_link(%L, %L, 50::smallint, sha256(''x''))', pg_temp.id(business), pg_temp.id('rights'))
    when 'again' then format('make_open_link_again(%L, %L, %L, sha256(''x''))', pg_temp.id(business), pg_temp.id('rights'),
                             case when link ~ '-' then link else pg_temp.id('no link')::text end)
    when 'list' then format('job_asks(%L, %L)', pg_temp.id(business), pg_temp.id('rights'))
    when 'remove' then format('remove_ask(%L, %L, %L)', pg_temp.id(business), pg_temp.id('rights'), ask)
    when 'stop' then format('stop_open_link(%L, %L)', pg_temp.id(business), pg_temp.id('rights')) end))) from rights_link
$$;
create temp table rights_said as
  select who, array_agg(pg_temp.owner_door(who, door, 'a') order by d) as said
    from (values ('ann', 1), ('mae', 2), ('hal', 3)) w(who, n),
         unnest(array['make', 'again', 'list', 'remove', 'stop']) with ordinality x(door, d)
   group by who, n;
select results_eq(
  $$select who, said from rights_said order by who$$,
  $$values ('ann', array_fill('error 42501'::text, array[5])),
           ('hal', array_fill('error 42501'::text, array[4]) || 'stopped'::text),
           ('mae', array_fill('error 42501'::text, array[5]))$$,
  'Given a tech, or `job.assign` without `team.manage` or the other way round, when they make, repeat, list or remove, then 42501; stopping needs only `job.assign`'
);

select results_eq(
  $$select array_agg(pg_temp.owner_door('bea', door, business) order by business, door), pg_temp.end_of('rights'), pg_temp.asks_saved('rights')
      from unnest(array['a', 'b']) business, unnest(array['again', 'list', 'make', 'remove', 'stop']) door$$,
  $$values (array_fill('error 42501'::text, array[5]) || array_fill('not_found'::text, array[5]), 'stopped', '1')$$,
  'Given an owner of business B, when they use a job or ask of A, with either business id, then nothing of A is found or changed'
);

select results_eq(
  $$select f.name, pg_temp.call(null, f.statement, 'jovi_api') ->> 'error', pg_temp.call(null, f.statement, 'authenticated') ->> 'error'
      from (values
        ('open_links', 'select to_jsonb(count(*)) from dispatch.open_links'),
        ('link_asks', 'select to_jsonb(count(*)) from dispatch.link_asks'),
        ('open_link_view', 'select dispatch.open_link_view(null::dispatch.open_links, null)'),
        ('known_phones', format('select to_jsonb(k) from identity.known_phones(%L, array[''+15556639001'']) k', pg_temp.id('a'))),
        ('end_open_links', format('select to_jsonb(dispatch.end_open_links(%1$L, %1$L, ''stopped'')::text)', pg_temp.id('a'))),
        ('tidy_open_links', 'select to_jsonb(dispatch.tidy_open_links(1)::text)')) f(name, statement)$$,
  $$select name, '42501', '42501' from unnest(array['open_links', 'link_asks', 'open_link_view', 'known_phones',
                                                    'end_open_links', 'tidy_open_links']) name$$,
  'Given `jovi_api` or `authenticated` at a table or core, when they read or call it, then 42501'
);

select * from finish();
rollback;
