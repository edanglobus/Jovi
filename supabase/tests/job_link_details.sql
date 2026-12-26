-- B655: the job behind the link, in the database: what the browser that took it sees, its two statuses and
-- giving it back. Spec: agent-os/specs/2026-12-25-2200-job-by-link/b655.md ("Database"). Words and layout:
-- job-link.page.test.ts. Page and database together: job-link.page.db.test.ts. Two calls at once:
-- job-link-page.repo.db.test.ts. Opening and accepting: job_link_page.sql.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b655 details ' || name)::uuid $$;

-- Key Pro: Olive owns it. Grace has an email. Rekey asks two things.
insert into auth.users (id, phone, phone_confirmed_at) values (pg_temp.id('olive'), '+15556550101', now());
insert into identity.users (id, phone, name) values (pg_temp.id('olive'), '+15556550101', 'Olive');
insert into identity.businesses (id, name, phone, time_zone, default_tech_percent) values
  (pg_temp.id('a'), 'Key Pro', '+15125550100', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('owner'), pg_temp.id('a'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('a'), pg_temp.id('owner'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('a'), pg_temp.id('olive'), pg_temp.id('owner'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, fields) values
  (pg_temp.id('type'), pg_temp.id('a'), 'rekey', 'Rekey', 'key', 30,
   '[{"key": "brand", "label": "Lock brand", "type": "text", "required": false},
     {"key": "locks", "label": "How many locks", "type": "number", "required": false},
     {"key": "color", "label": "Color", "type": "text", "required": false}]');
insert into customers.customers (id, business_id, phone, name, last_address, job_count, email) values
  (pg_temp.id('cust'), pg_temp.id('a'), '+15551655101', 'Grace Kim', '7 Cedar Ct', 1, 'grace@example.com');

-- New jobs for now with everything filled but the color, and maybe their own percent.
create function pg_temp.jobs(tags text[], percent smallint default null) returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, urgent, notes, job_percent,
                         quoted_price_cents, tax_basis_points, custom_fields)
  select pg_temp.id(tag), pg_temp.id('a'), pg_temp.id('cust'), pg_temp.id('type'), '7 Cedar Ct',
         pg_temp.id('olive'), true, 'Gate code 4417', percent, 15000, 825, '{"locks": 3, "brand": "Schlage"}'
    from unnest(tags) tag;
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

-- What Olive does. Rosa's phone ends with 9101, Sam's with 9102.
create function pg_temp.send(job text, token text, name text default 'Rosa') returns jsonb language sql as $$
  select pg_temp.as_olive(format(
    'select to_jsonb(dispatch.send_link(%L, %L, null, %L, %L, 55::smallint, sha256(%L)))',
    pg_temp.id('a'), pg_temp.id(job), name,
    case name when 'Rosa' then '+15556559101' else '+15556559102' end, token))
$$;
create function pg_temp.renew(job text, old_token text, token text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select dispatch.renew_link(%L, %L, %L, sha256(%L))', pg_temp.id('a'), pg_temp.id(job),
    (select id from dispatch.job_links where token_hash = sha256(old_token::bytea)), token))
$$;
create function pg_temp.stop(job text, token text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select dispatch.stop_link(%L, %L, %L)', pg_temp.id('a'), pg_temp.id(job),
    (select id from dispatch.job_links where token_hash = sha256(token::bytea))))
$$;
create function pg_temp.set_percent(job text, percent int) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select jobs.set_job_percent(%L, %L, %L::smallint)', pg_temp.id('a'), pg_temp.id(job), percent))
$$;
create function pg_temp.take_back(job text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select dispatch.take_back_job(%L, %L)', pg_temp.id('a'), pg_temp.id(job)))
$$;
create function pg_temp.cancel(job text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select jobs.cancel_job(%L, %L, ''Customer changed their mind'')',
           pg_temp.id('a'), pg_temp.id(job)))
$$;
create function pg_temp.detail(job text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select jobs.job_detail(%L, %L)', pg_temp.id('a'), pg_temp.id(job))) -> 'job'
$$;
-- Every step from where the job is up to `status`, as the database owner.
create function pg_temp.walk(job text, status text) returns void language plpgsql as $$
declare
  steps text[] := array['accepted', 'on_the_way', 'arrived', 'done'];
  step text;
begin
  foreach step in array steps loop
    continue when array_position(steps, step) <=
                  (select array_position(steps, j.status) from jobs.jobs j where j.id = pg_temp.id(job));
    update jobs.jobs j set status = step, closed_at = case when step = 'done' then now() end,
                           closed_by = case when step = 'done' then j.tech_id end
     where j.id = pg_temp.id(job);
    exit when step = walk.status;
  end loop;
end
$$;

-- The doors, as the page calls them: with no caller. A null browser sends no cookie.
create function pg_temp.page(token text, browser text default 'phone') returns jsonb language sql as $$
  select pg_temp.call(null, format('select dispatch.job_link_page(sha256(%L), sha256(%L))', token, browser))
$$;
create function pg_temp.accept(token text, browser text default 'phone', digits text default '9101') returns jsonb
language sql as $$
  select pg_temp.call(null, format('select dispatch.accept_job_link(sha256(%L), sha256(%L), %L)', token, browser, digits))
$$;
create function pg_temp.move(token text, status text, browser text default 'phone') returns jsonb language sql as $$
  select pg_temp.call(null, format('select dispatch.move_job_link(sha256(%L), sha256(%L), %L)', token, browser, status))
$$;
create function pg_temp.give(token text, reason text default 'I''m running late', browser text default 'phone')
returns jsonb language sql as $$
  select pg_temp.call(null, format('select dispatch.give_back_job_link(sha256(%L), sha256(%L), %L)', token, browser, reason))
$$;
-- New jobs `tags`, each with the link `<tag>-1`, taken by Rosa in the browser "phone".
create function pg_temp.taken(tags text[], percent smallint default null) returns void language sql as $$
  select pg_temp.jobs(tags, percent);
  select pg_temp.send(tag, tag || '-1') from unnest(tags) tag;
  select pg_temp.accept(tag || '-1') from unnest(tags) tag;
$$;

-- An answer in short: "taken arrived" with the job's status in it, "given_back", or "error 42883".
create function pg_temp.short(answer jsonb) returns text language sql as $$
  select coalesce('error ' || (answer ->> 'error'),
                  concat_ws(' ', answer ->> 'state', answer -> 'job' ->> 'status'), 'nothing')
$$;
-- Anything of the customer or the job that only its browser may see.
create function pg_temp.tells(answer jsonb) returns boolean language sql as
  $$ select answer::text ~ 'Grace|1655101|example\.com|Cedar|4417|Schlage|15000' $$;
-- The keys are there and say null: an answer of before B655 has no `job`, one of before B656 no `money`.
create function pg_temp.no_job(answer jsonb) returns boolean language sql as $$
  select coalesce(answer -> 'job' = 'null'::jsonb and answer -> 'money' = 'null'::jsonb, false) and not pg_temp.tells(answer)
$$;

-- "accepted Rosa 55": the job's status, who has it and its own percent.
create function pg_temp.job(tag text) returns text language sql as $$
  select concat_ws(' ', j.status, coalesce(o.name, 'nobody'), coalesce(j.job_percent::text, 'none'))
    from jobs.jobs j left join identity.outside_techs o on o.user_id = j.tech_id
   where j.id = pg_temp.id(tag)
$$;
create function pg_temp.moves(job text) returns text[] language sql as $$
  select array_agg(e.to_status order by e.occurred_at, e.id) from jobs.job_events e
   where e.job_id = pg_temp.id(job) and e.to_status in ('on_the_way', 'arrived')
$$;
-- The event that sends the customer the "on the way" email (on_the_way_email.sql).
create function pg_temp.emails(job text) returns int language sql as $$
  select count(*)::int from platform.outbox
   where name = 'JobMovedOnTheWay' and payload ->> 'jobId' = pg_temp.id(job)::text
$$;
create function pg_temp.told_back(job text) returns int language sql as $$
  select count(*)::int from messaging.notifications
   where job_id = pg_temp.id(job) and user_id = pg_temp.id('olive') and category = 'job_handed_back'
$$;
-- Every row a press could change, to prove that nothing did.
create function pg_temp.rows_of(job text) returns text language sql as $$
  select concat_ws(' ', (select j::text from jobs.jobs j where j.id = pg_temp.id(job)),
    (select string_agg(o::text, ' ' order by o.id) from dispatch.job_offers o where o.job_id = pg_temp.id(job)),
    (select string_agg(l::text, ' ' order by l.id) from dispatch.job_links l where l.job_id = pg_temp.id(job)),
    (select count(*) from dispatch.hand_backs h where h.job_id = pg_temp.id(job)),
    (select count(*) from jobs.job_events e where e.job_id = pg_temp.id(job)),
    (select count(*) from messaging.notifications n where n.job_id = pg_temp.id(job)),
    (select count(*) from platform.outbox o where o.payload::text like '%' || pg_temp.id(job)::text || '%'))
$$;

-- The details

select pg_temp.taken(array['open']);
create temp table opened as select pg_temp.page('open-1') as answer;
select results_eq(
  $$select answer ->> 'state', answer -> 'job', (answer -> 'facts' ->> 'tech_percent')::int from opened$$,
  $$values ('taken', '{"status": "accepted", "customer": {"name": "Grace Kim", "phone": "+15551655101"},
     "address": "7 Cedar Ct", "notes": "Gate code 4417", "quoted_price_cents": 15000, "tax_basis_points": 825,
     "start_tax_basis_points": 825, "fields": [{"key": "brand", "label": "Lock brand", "value": "Schlage"},
                {"key": "locks", "label": "How many locks", "value": 3}],
     "share_changed": false}'::jsonb, 55)$$,
  'Given an accepted job, when its browser opens the link, then it shows the customer''s name and phone, address, note, fields, price told and share'
);

select results_eq(
  $$select (select count(*)::int from jsonb_object_keys(answer -> 'job' -> 'customer')), answer::text ~* 'email|example\.com' from opened$$,
  $$values (2, false)$$,
  'Given a customer with an email, when the page shows the job, then the email is not in it: a tech in the app doesn''t see it either'
);

-- One link in every state that is not "taken in this browser".
select pg_temp.jobs(array['waiting', 'wrong', 'no', 'late', 'stopped', 'lost', 'gone']);
select pg_temp.send(j, j || '-1') from unnest(array['waiting', 'wrong', 'no', 'late', 'stopped', 'lost', 'gone']) j;
select pg_temp.send('lost', 'lost-sam', 'Sam');
select pg_temp.accept('lost-sam', 'sam', '9102');
select pg_temp.accept('wrong-1', 'phone', '0000') from generate_series(1, 5);
select pg_temp.call(null, 'select dispatch.decline_job_link(sha256(''no-1''))');
update dispatch.job_links set ends_at = now() - interval '1 minute' where token_hash = sha256('late-1');
select pg_temp.stop('stopped', 'stopped-1');
select pg_temp.taken(array['back', 'canceled', 'closed', 'given', 'renewed']);
select pg_temp.take_back('back'), pg_temp.cancel('canceled'), pg_temp.walk('closed', 'done');
select dispatch.hand_back_as(pg_temp.id('a'), pg_temp.id('given'), (select tech_id from jobs.jobs where id = pg_temp.id('given')), 'Late');
select pg_temp.renew('renewed', 'renewed-1', 'renewed-2');
select pg_temp.accept('gone-1');
update jobs.jobs set deleted_at = now() where id = pg_temp.id('gone');
create temp table hidden (n int, answer jsonb);
insert into hidden values
  (1, pg_temp.page('waiting-1')), (2, pg_temp.page('renewed-2')), (3, pg_temp.page('open-1', 'laptop')),
  (4, pg_temp.page('open-1', null)), (5, pg_temp.page('renewed-1')), (6, pg_temp.page('wrong-1')),
  (7, pg_temp.page('no-1')), (8, pg_temp.page('late-1')), (9, pg_temp.page('stopped-1')), (10, pg_temp.page('lost-1')),
  (11, pg_temp.page('back-1')), (12, pg_temp.page('canceled-1')), (13, pg_temp.page('closed-1')),
  (14, pg_temp.page('given-1')), (15, pg_temp.page('gone-1')), (16, pg_temp.page('unknown'));
select results_eq(
  $$select array_agg(answer ->> 'state' order by n), array_agg(n order by n) filter (where not pg_temp.no_job(answer)) from hidden$$,
  $$values (array['waiting', 'new_browser', 'other_browser', 'other_browser', 'replaced', 'wrong_digits', 'said_no', 'ran_out',
                  'stopped', 'someone_else', 'taken_back', 'canceled', 'done', 'given_back', 'ended', 'not_found'], null::int[])$$,
  'Given a waiting link, a new link on a taken job, another browser, no cookie, or any link that is over, when the page is asked for, then the answer of the database holds no customer, address, note, field or price'
);

select pg_temp.taken(array['to-close']);
select pg_temp.walk('to-close', 'arrived');
create temp table before_close as select pg_temp.page('to-close-1') as answer;
select pg_temp.walk('to-close', 'done');
select results_eq(
  $$select pg_temp.tells(answer), pg_temp.short(pg_temp.page('to-close-1')), pg_temp.no_job(pg_temp.page('to-close-1')) from before_close$$,
  $$values (true, 'done', true)$$,
  'Given the job is closed, when the page opens, then the customer''s details are gone'
);

select pg_temp.taken(array['bare', 'free']);
update jobs.jobs set notes = null, custom_fields = '{}', quoted_price_cents = null, tax_basis_points = null where id = pg_temp.id('bare');
update jobs.jobs set quoted_price_cents = 0 where id = pg_temp.id('free');
select results_eq(
  $$select a.bare -> 'notes', a.bare -> 'fields', a.bare -> 'quoted_price_cents', a.bare -> 'tax_basis_points', a.free -> 'quoted_price_cents'
      from (select pg_temp.page('bare-1') -> 'job' as bare, pg_temp.page('free-1') -> 'job' as free) a$$,
  $$values ('null'::jsonb, '[]'::jsonb, 'null'::jsonb, 'null'::jsonb, '0'::jsonb)$$,
  'Given no note, no fields, no price or no tax rate, when the page shows, then those rows are missing; a price of $0.00 shows'
);

-- What the page says of the share after each step.
select pg_temp.taken(array['share']);
create temp table share_said (n int, step text, answer jsonb);
insert into share_said values (1, 'accepted', pg_temp.page('share-1'));
select pg_temp.set_percent('share', 60);
insert into share_said values (2, 'changed', pg_temp.page('share-1'));
select pg_temp.renew('share', 'share-1', 'share-2');
insert into share_said values (3, 'changed, new link', pg_temp.accept('share-2', 'laptop'));
select pg_temp.set_percent('share', 55);
insert into share_said values (4, 'the same again', pg_temp.page('share-2', 'laptop'));
select pg_temp.set_percent('share', null);
update identity.outside_techs set tech_percent = 50 where business_id = pg_temp.id('a') and name = 'Rosa';
insert into share_said values (5, 'cleared', pg_temp.page('share-2', 'laptop'));
select results_eq(
  $$select step, (answer -> 'facts' ->> 'tech_percent')::int, (answer -> 'job' ->> 'share_changed')::boolean from share_said order by n$$,
  $$values ('accepted', 55, false), ('changed', 60, true), ('changed, new link', 60, true), ('the same again', 55, false),
           ('cleared', 50, true)$$,
  'Given the owner changes the share after Accept, when the page loads, then it shows the new share and "Changed by {business}"; the same share, or no change, shows no such words'
);

-- Statuses

select pg_temp.taken(array['drive']);
create temp table drive (n int, said text, owner_sees text, emails int);
insert into drive select 1, pg_temp.short(pg_temp.move('drive-1', 'on_the_way')), pg_temp.detail('drive') ->> 'status', pg_temp.emails('drive');
insert into drive select 2, pg_temp.short(pg_temp.move('drive-1', 'arrived')), pg_temp.detail('drive') ->> 'status', pg_temp.emails('drive');
select results_eq(
  $$select said, owner_sees, emails from drive order by n$$,
  $$values ('taken on_the_way', 'on_the_way', 1), ('taken arrived', 'arrived', 1)$$,
  'Given an accepted job, when I''m on my way and then I''ve arrived are pressed, then the owner sees each, and the customer gets the same email as from any tech'
);

select pg_temp.taken(array['twice']);
select pg_temp.move('twice-1', 'on_the_way');
create temp table twice as select pg_temp.rows_of('twice') as before;
create temp table twice_said as select pg_temp.move('twice-1', 'on_the_way') as answer;
select results_eq(
  $$select pg_temp.short(answer), before = pg_temp.rows_of('twice'), pg_temp.moves('twice'), pg_temp.emails('twice') from twice, twice_said$$,
  $$values ('taken on_the_way', true, array['on_the_way'], 1)$$,
  'Given a status pressed twice, when the second arrives, then the page shows the job as it is: one event, one email'
);

select pg_temp.taken(array['tab-past', 'tab-early']);
select pg_temp.walk('tab-past', 'arrived');
create temp table tabs as select pg_temp.rows_of('tab-past') as past, pg_temp.rows_of('tab-early') as early;
create temp table tabs_said as
  select pg_temp.short(pg_temp.move('tab-past-1', 'on_the_way')) as past_said, pg_temp.short(pg_temp.move('tab-early-1', 'arrived')) as early_said;
select results_eq(
  $$select past_said, early_said, past = pg_temp.rows_of('tab-past'), early = pg_temp.rows_of('tab-early') from tabs, tabs_said$$,
  $$values ('taken arrived', 'taken accepted', true, true)$$,
  'Given an old tab, when On my way is pressed on an arrived job, or Arrived before On my way, then nothing changes and the page shows the job as it is'
);

select pg_temp.taken(array['odd']);
create temp table odd as select pg_temp.rows_of('odd') as before;
create temp table odd_said as select array_agg(pg_temp.short(pg_temp.move('odd-1', s)) order by n) as said
  from unnest(array['done', 'canceled', 'accepted', '', null]) with ordinality x(s, n);
select results_eq(
  $$select said, before = pg_temp.rows_of('odd') from odd, odd_said$$,
  $$values (array_fill('error 22023'::text, array[5]), true)$$,
  'Given a status that is not one of the two, or none, when it reaches the database, then it refuses (22023) and nothing changes'
);

select pg_temp.taken(array['logged']);
create temp table seen_log as select id from audit.log;
select pg_temp.move('logged-1', 'on_the_way');
select pg_temp.move('logged-1', 'arrived');
create temp table new_log as select * from audit.log l where not exists (select 1 from seen_log s where s.id = l.id);
select results_eq(
  $$select (select array_agg(e.to_status order by e.occurred_at) from jobs.job_events e, jobs.jobs j
             where j.id = pg_temp.id('logged') and e.job_id = j.id and e.user_id = j.tech_id and e.to_status in ('on_the_way', 'arrived')),
           (select array_agg(distinct o.name) from new_log l left join identity.outside_techs o on o.user_id = l.actor_user_id
             where l.table_name = 'jobs.jobs'),
           (select count(*)::int from new_log where table_name = 'jobs.jobs'),
           (select count(*)::int from platform.acting_person)$$,
  $$values (array['on_the_way', 'arrived'], array['Rosa'], 2, 0)$$,
  'Given a status, when the job''s events and the audit log are read, then they name the tech as who did it'
);

-- Give back

select pg_temp.taken(array['back-1st', 'back-2nd']);
select pg_temp.move('back-2nd-1', 'on_the_way');
create temp table back as
  select j, n, pg_temp.give(j || '-1', 'It''s not my kind of work') as answer from unnest(array['back-1st', 'back-2nd']) with ordinality x(j, n);
create temp table back_after as
  select j, pg_temp.job(j) as job, pg_temp.told_back(j) as told,
         (select string_agg(h.reason || ', ' || o.name || ', ' || h.from_status, '; ') from dispatch.hand_backs h
            join identity.outside_techs o on o.user_id = h.tech_id where h.job_id = pg_temp.id(j)) as kept
    from back;
select results_eq(
  $$select j, pg_temp.short(answer), pg_temp.no_job(answer), job, told, kept, pg_temp.short(pg_temp.accept(j || '-1')), pg_temp.job(j)
      from back join back_after using (j) order by n$$,
  $$values ('back-1st', 'given_back', true, 'new nobody none', 1, 'It''s not my kind of work, Rosa, accepted', 'given_back', 'new nobody none'),
           ('back-2nd', 'given_back', true, 'new nobody none', 1, 'It''s not my kind of work, Rosa, on_the_way', 'given_back', 'new nobody none')$$,
  'Given a reason, when the job is given back, then it needs a tech again and the owner gets the notice; this link can''t take it again'
);

select results_eq(
  $$select pg_temp.detail('back-1st') -> 'given_back' ->> 'tech_name', pg_temp.detail('back-1st') -> 'given_back' ->> 'reason'$$,
  $$values ('Rosa', 'It''s not my kind of work')$$,
  'Given the owner opens the job after it, when they look, then the reason stands there in the words the tech picked'
);

select pg_temp.taken(array['mute']);
create temp table mute as select pg_temp.rows_of('mute') as before;
create temp table mute_said as select array_agg(pg_temp.short(pg_temp.give('mute-1', r)) order by n) as said
  from unnest(array['', '  ', null]) with ordinality x(r, n);
select results_eq(
  $$select said, before = pg_temp.rows_of('mute') from mute, mute_said$$,
  $$values (array_fill('error 22023'::text, array[3]), true)$$,
  'Given no reason, when a give back reaches the database, then it refuses (22023) and nothing changes'
);

select pg_temp.taken(array['there']);
select pg_temp.walk('there', 'arrived');
create temp table there as select pg_temp.rows_of('there') as before;
create temp table there_said as select pg_temp.give('there-1') as answer;
select results_eq(
  $$select pg_temp.short(answer), before = pg_temp.rows_of('there') from there, there_said$$,
  $$values ('taken arrived', true)$$,
  'Given the tech has arrived, when Give it back is pressed, then nothing changes and the answer still has the job'
);

create temp table again as select pg_temp.rows_of('back-1st') as before;
create temp table again_said as select pg_temp.give('back-1st-1', 'Something else') as answer;
select results_eq(
  $$select pg_temp.short(answer), before = pg_temp.rows_of('back-1st') from again, again_said$$,
  $$values ('given_back', true)$$,
  'Given a job was given back and the answer got lost, when it is pressed again, then the page says it was given back and nothing is written'
);

-- plain: 35 before Accept. changed: the owner set 60 after it. moved: on the way first.
select pg_temp.taken(array['own-plain', 'own-changed', 'own-moved'], 35::smallint);
create temp table own as select array_agg(pg_temp.job(j)) as during from unnest(array['own-plain', 'own-changed', 'own-moved']) j;
select pg_temp.set_percent('own-changed', 60), pg_temp.move('own-moved-1', 'on_the_way');
select pg_temp.give(j || '-1') from unnest(array['own-plain', 'own-changed', 'own-moved']) j;
select results_eq(
  $$select during, (select array_agg(pg_temp.job(j)) from unnest(array['own-plain', 'own-changed', 'own-moved']) j) from own$$,
  $$values (array_fill('accepted Rosa 55'::text, array[3]), array_fill('new nobody 35'::text, array[3]))$$,
  'Given a job with its own percent, when it is given back on the page, then the job has what it had before Accept'
);

-- Only this browser

-- Both presses on one link.
create function pg_temp.both(token text, browser text default 'phone') returns jsonb[] language sql as
  $$ select array[pg_temp.move(token, 'on_the_way', browser), pg_temp.give(token, 'Something else', browser)] $$;

select pg_temp.taken(array['mine']);
create temp table mine as select pg_temp.rows_of('mine') as before;
create temp table mine_said as
  select n, a as answer from (values (1, pg_temp.both('mine-1', 'laptop')), (2, pg_temp.both('mine-1', null)), (3, pg_temp.both('unknown'))) x(n, answers),
         unnest(answers) a;
select results_eq(
  $$select (select array_agg(pg_temp.short(answer) order by n) from mine_said),
           (select bool_and(pg_temp.no_job(answer)) and not bool_or(answer::text ~ 'Rosa|Rekey') from mine_said), before = pg_temp.rows_of('mine') from mine$$,
  $$values (array['other_browser', 'other_browser', 'other_browser', 'other_browser', 'not_found', 'not_found'], true, true)$$,
  'Given another browser, no cookie, or an unknown token, when a status or give back is pressed, then nothing changes and no customer detail shows'
);

-- Olive owns a second business, where Bo took a job in the browser "bo".
insert into identity.businesses (id, name, phone, time_zone, default_tech_percent) values
  (pg_temp.id('b'), 'Lock Star', '+15125550200', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name) values (pg_temp.id('owner-b'), pg_temp.id('b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('b'), pg_temp.id('owner-b'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('b'), pg_temp.id('olive'), pg_temp.id('owner-b'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('type-b'), pg_temp.id('b'), 'rekey', 'Rekey', 'key', 30);
insert into customers.customers (id, business_id, phone) values (pg_temp.id('cust-b'), pg_temp.id('b'), '+15551655102');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, urgent) values
  (pg_temp.id('of-b'), pg_temp.id('b'), pg_temp.id('cust-b'), pg_temp.id('type-b'), '9 Birch Rd', pg_temp.id('olive'), true);
select pg_temp.as_olive(format(
  'select to_jsonb(dispatch.send_link(%L, %L, null, ''Bo'', ''+15556559103'', 55::smallint, sha256(''of-b-1'')))',
  pg_temp.id('b'), pg_temp.id('of-b')));
select pg_temp.accept('of-b-1', 'bo', '9103');
create temp table bo as select pg_temp.rows_of('mine') as before;
create temp table bo_said as
  select n, a as answer from unnest(pg_temp.page('mine-1', 'bo') || pg_temp.both('mine-1', 'bo')) with ordinality x(a, n);
select results_eq(
  $$select pg_temp.short(pg_temp.page('of-b-1', 'bo')), (select array_agg(pg_temp.short(answer) order by n) from bo_said),
           (select bool_and(pg_temp.no_job(answer)) from bo_said), before = pg_temp.rows_of('mine') from bo$$,
  $$values ('taken accepted', array['other_browser', 'other_browser', 'other_browser'], true, true)$$,
  'Given a browser that has a job of another business, when it opens this link or presses its buttons, then it is another browser: no customer detail shows and nothing changes'
);

select pg_temp.jobs(array['digits']), pg_temp.send('digits', 'digits-1');
select pg_temp.taken(array['digits-new']);
select pg_temp.renew('digits-new', 'digits-new-1', 'digits-new-2');
create temp table digits as select pg_temp.rows_of('digits') || pg_temp.rows_of('digits-new') as before;
create temp table digits_said as
  select n, a as answer from (values (1, pg_temp.both('digits-1')), (2, pg_temp.both('digits-new-2'))) x(n, answers), unnest(answers) a;
select results_eq(
  $$select (select array_agg(pg_temp.short(answer) order by n) from digits_said), (select bool_and(pg_temp.no_job(answer)) from digits_said),
           before = pg_temp.rows_of('digits') || pg_temp.rows_of('digits-new') from digits$$,
  $$values (array['waiting', 'waiting', 'new_browser', 'new_browser'], true, true)$$,
  'Given a link that waits for digits, when a status or give back is posted, then nothing changes and the digits show'
);

select pg_temp.taken(array['off-back', 'off-canceled', 'off-closed', 'off-new']);
select pg_temp.take_back('off-back'), pg_temp.cancel('off-canceled'), pg_temp.walk('off-closed', 'done'),
       pg_temp.renew('off-new', 'off-new-1', 'off-new-2');
create temp table off as
  select j, n, pg_temp.rows_of(j) as before from unnest(array['off-back', 'off-canceled', 'off-closed', 'off-new']) with ordinality x(j, n);
create temp table off_said as select j, pg_temp.both(j || '-1') as answers from off;
select results_eq(
  $$select j, pg_temp.short(answers[1]), pg_temp.short(answers[2]), pg_temp.no_job(answers[1]) and pg_temp.no_job(answers[2]), before = pg_temp.rows_of(j)
      from off join off_said using (j) order by n$$,
  $$values ('off-back', 'taken_back', 'taken_back', true, true), ('off-canceled', 'canceled', 'canceled', true, true),
           ('off-closed', 'done', 'done', true, true), ('off-new', 'replaced', 'replaced', true, true)$$,
  'Given the owner takes the job back, cancels it, closes it or makes a new link, when a status or give back is pressed, then nothing changes and no customer detail shows'
);

create temp table doors (part int, n int, name text, statement text);
insert into doors values
  (1, 1, 'move_job_link', 'select dispatch.move_job_link(sha256(''x''), sha256(''y''), ''arrived'')'),
  (1, 2, 'give_back_job_link', 'select dispatch.give_back_job_link(sha256(''x''), sha256(''y''), ''Late'')'),
  (2, 1, 'hold_link', 'select to_jsonb(h) from dispatch.hold_link(sha256(''x''), sha256(''y''), array[''taken'']) h'),
  (2, 2, 'held_job_as', format('select jobs.held_job_as(%1$L, %1$L, %1$L)', pg_temp.id('a')));
select results_eq(
  $$select name, pg_temp.call(pg_temp.id('olive'), statement) ->> 'error', pg_temp.short(pg_temp.call(null, statement)),
           pg_temp.call(null, replace(statement, 'sha256(''x'')', '''short''::bytea')) ->> 'error',
           pg_temp.call(null, replace(statement, 'sha256(''y'')', '''short''::bytea')) ->> 'error' from doors where part = 1 order by n$$,
  $$values ('move_job_link', '42501', 'not_found', '22023', '22023'), ('give_back_job_link', '42501', 'not_found', '22023', '22023')$$,
  'Given a signed-in caller, when they reach a new page function, then 42501; with no caller it answers, and refuses a hash that isn''t 32 bytes'
);

select results_eq(
  $$select as_role, name, pg_temp.call(null, statement, as_role) ->> 'error'
      from doors, unnest(array['authenticated', 'jovi_api']) as_role where part = 2 or as_role = 'authenticated' order by as_role, part, n$$,
  $$values ('authenticated', 'move_job_link', '42501'), ('authenticated', 'give_back_job_link', '42501'),
           ('authenticated', 'hold_link', '42501'), ('authenticated', 'held_job_as', '42501'),
           ('jovi_api', 'hold_link', '42501'), ('jovi_api', 'held_job_as', '42501')$$,
  'Given `authenticated`, or `jovi_api` on a core, when they call it, then 42501'
);

select * from finish();
rollback;
