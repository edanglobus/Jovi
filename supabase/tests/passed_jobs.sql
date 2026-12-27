-- B661 part a: the code, the copy and the wall, in the database. Spec:
-- agent-os/specs/2026-12-26-1000-pass-to-business/b661.md. Routes and races: passed-jobs.*.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b661 ' || name)::uuid $$;

-- A, Lone Star Locks, sends (Olive). B, North Key, takes (Bea owner, Ben tech, Hal assigns only,
-- Mae manages the team only, Meg holds both). C is a third business (Cy).
create temp table people (n int, who text);
insert into people select n, who from unnest(array['olive','bea','ben','hal','mae','meg','cy','nia'])
  with ordinality x(who, n);
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(who), '+1555661000' || n, now() from people;
insert into identity.users (id, phone, name)
  select pg_temp.id(who), '+1555661000' || n, initcap(who) from people;
insert into identity.businesses (id, name, phone, time_zone, default_tech_percent) values
  (pg_temp.id('a'), 'Lone Star Locks', '+15125550100', 'America/Chicago', 40),
  (pg_temp.id('b'), 'North Key', '+15125550200', 'America/New_York', 45),
  (pg_temp.id('c'), 'Third Lock', '+15125550300', 'America/New_York', 30);
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id(b || ' ' || k), pg_temp.id(b), k, initcap(k)
    from unnest(array['a','b','c']) b, unnest(array['owner','technician','dispatcher','manager','both']) k;
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(b || ' owner'), p.key from unnest(array['a','b','c']) b, identity.permissions p
  union all select pg_temp.id('b'), pg_temp.id('b technician'), k
    from unnest(array['job.accept','job.update_status','job.close','job.add_own']) k
  union all select pg_temp.id('b'), pg_temp.id('b dispatcher'), k from unnest(array['job.assign','job.view_all']) k
  union all select pg_temp.id('b'), pg_temp.id('b manager'), 'team.manage'
  union all select pg_temp.id('b'), pg_temp.id('b both'), k from unnest(array['job.assign','team.manage']) k;
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.id(b), pg_temp.id(who), pg_temp.id(b || ' ' || role)
    from (values ('a','olive','owner'), ('b','bea','owner'), ('b','ben','technician'), ('b','hal','dispatcher'),
                 ('b','mae','manager'), ('b','meg','both'), ('c','cy','owner')) m(b, who, role);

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
create function pg_temp.as(who text, statement text) returns jsonb language sql as
  $$ select pg_temp.call(pg_temp.id(who), statement) $$;
-- A value as text, or the SQLSTATE it fails with, so what is missing fails only its own line.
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
grant usage on schema extensions to jovi_api;

insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, fields, tech_percent)
select pg_temp.id(b || ' ' || key), pg_temp.id(b), key, name, icon, 45, fields::jsonb, percent
  from (values
    ('a','rekey','Rekey','key','[{"key":"cylinders","label":"Cylinders","type":"number","required":false}]',null::smallint),
    ('a','safe','Safe','lock','[{"key":"brand","label":"Brand","type":"text","required":false}]',null),
    ('a','gate','Gate','car','[{"key":"gate","label":"Gate","type":"text","required":false}]',null),
    ('b','rekey','Rekey','home','[{"key":"cylinders","label":"Cylinders","type":"number","required":false}]',null),
    ('b','safe','Safe','key','[{"key":"model","label":"Model","type":"text","required":false}]',25)
  ) t(b, key, name, icon, fields, percent);

insert into customers.customers (id, business_id, phone, name, email, last_address, job_count) values
  (pg_temp.id('grace'), pg_temp.id('a'), '+15556614101', 'Grace Kim', 'grace@example.com', '7 Cedar Ct', 1);

-- A job of A with everything on it.
create function pg_temp.job(tag text, type text default 'rekey') returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, scheduled_at, urgent,
                         notes, quoted_price_cents, tax_basis_points, duration_minutes, lead_source, custom_fields)
  values (pg_temp.id(tag), pg_temp.id('a'), pg_temp.id('grace'), pg_temp.id('a ' || type), '7 Cedar Ct',
          pg_temp.id('olive'), date_trunc('hour', now()) + interval '2 days', true, 'Gate code 4417', 18500, 825, 75,
          'yelp', case type when 'rekey' then '{"cylinders": 3}' when 'safe' then '{"brand": "Acme"}'
                  else '{"gate": "North"}' end::jsonb);
  insert into jobs.job_places (business_id, job_id, city, postal_code, lat, lng)
  values (pg_temp.id('a'), pg_temp.id(tag), 'Austin', '78702', 30.26, -97.71);
$$;
create function pg_temp.send(tag text, name text default 'Rosa', phone text default '+15556619101') returns jsonb
language sql as $$
  select pg_temp.as('olive', format('select to_jsonb(dispatch.send_link(%L, %L, null, %L, %L, 55::smallint, sha256(%L)))',
    pg_temp.id('a'), pg_temp.id(tag), name, phone, tag || '-link'))
$$;
create function pg_temp.accept(tag text, digits text default '9101') returns jsonb language sql as $$
  select pg_temp.call(null, format('select dispatch.accept_job_link(sha256(%L), sha256(''phone''), %L)', tag || '-link', digits))
$$;
create function pg_temp.page(tag text, browser text default 'phone') returns jsonb language sql as $$
  select pg_temp.call(null, format('select dispatch.job_link_page(sha256(%L), sha256(%L))', tag || '-link', browser))
$$;
create function pg_temp.make_code(tag text, code text, browser text default 'phone') returns jsonb
language sql as $$
  select pg_temp.call(null, format('select dispatch.make_pass_code(sha256(%L), %s, sha256(%L))', tag || '-link',
    case when browser is null then 'null' else format('sha256(%L)', browser) end, code))
$$;
-- A job sent to Rosa, accepted in the browser 'phone', with the code `<tag>-code`.
create function pg_temp.ready(tag text, type text default 'rekey') returns void language plpgsql as $$
begin
  perform pg_temp.job(tag, type);
  perform pg_temp.send(tag);
  perform pg_temp.accept(tag);
  perform pg_temp.make_code(tag, tag || '-code');
end
$$;
create function pg_temp.take(who text, business text, code text) returns jsonb language sql as $$
  select pg_temp.as(who, format('select dispatch.take_pass(%L, sha256(%L))', pg_temp.id(business), code))
$$;
create function pg_temp.look(who text, code text) returns jsonb language sql as $$
  select pg_temp.as(who, format('select dispatch.look_at_pass(sha256(%L))', code))
$$;
-- The copy of the job `tag`; null while there is none.
create function pg_temp.copy(tag text) returns uuid language plpgsql as $$
declare
  answer uuid;
begin
  execute 'select to_job_id from dispatch.passes where job_id = $1' into answer using pg_temp.id(tag);
  return answer;
exception when others then
  return null;
end
$$;

create function pg_temp.code_saved(tag text, code text) returns text language sql as $$
  select pg_temp.value_of(format(
    'select concat_ws('' '', coalesce(pass_code_hash = sha256(%L), false), pass_code_ends_at = now() + interval ''30 minutes'')
       from dispatch.job_links where token_hash = sha256(%L)', code, tag || '-link'))
$$;
create function pg_temp.has_code(tag text) returns text language sql as $$
  select pg_temp.value_of(format('select (pass_code_hash is not null)::text from dispatch.job_links
    where token_hash = sha256(%L)', tag || '-link'))
$$;
create function pg_temp.said(answer jsonb) returns text language sql as $$
  select coalesce('error ' || (answer ->> 'error'), answer ->> 'outcome', answer ->> 'state', 'nothing')
$$;
-- Every row of A's job a press could change.
create function pg_temp.rows_of(tag text) returns text language sql as $$
  select concat_ws(' ', (select j::text from jobs.jobs j where j.id = pg_temp.id(tag)),
    (select string_agg(o::text, ' ' order by o.id) from dispatch.job_offers o where o.job_id = pg_temp.id(tag)),
    (select string_agg(l::text, ' ' order by l.id) from dispatch.job_links l where l.job_id = pg_temp.id(tag)))
$$;
create function pg_temp.passes(tag text) returns text language sql as $$
  select pg_temp.value_of(format('select count(*)::text from dispatch.passes where job_id = %L', pg_temp.id(tag)))
$$;

-- The code

select pg_temp.job('code');
select pg_temp.send('code');
select pg_temp.accept('code');
create temp table made as select pg_temp.make_code('code', 'first') as answer;
create temp table first_saved as select pg_temp.code_saved('code', 'first') as saved;
select pg_temp.make_code('code', 'second');
select is(
  concat_ws(', ', (select saved from first_saved), pg_temp.code_saved('code', 'second'),
    pg_temp.value_of($q$select (l::text ~ 'first|second')::text from dispatch.job_links l where token_hash = sha256('code-link')$q$),
    pg_temp.said(pg_temp.look('bea', 'first'))),
  't t, t t, false, code_ended',
  'Given a job accepted by link, when the code is made in the browser that accepted, then only its hash is saved, it ends in 30 minutes, and an older code of this link stops');

select pg_temp.job(t), pg_temp.send(t) from unnest(array['nocode', 'waits', 'over', 'way']) t;
select pg_temp.accept(t) from unnest(array['nocode', 'way']) t;
select pg_temp.as('olive', format('select dispatch.stop_link(%L, %L, %L)',
  pg_temp.id('a'), pg_temp.id('over'), (select id from dispatch.job_links where job_id = pg_temp.id('over'))));
select pg_temp.call(null, $q$select dispatch.move_job_link(sha256('way-link'), sha256('phone'), 'on_the_way')$q$);
create temp table refused as
  select 1 as n, pg_temp.said(pg_temp.make_code('nocode', 'x1', 'laptop')) as said, pg_temp.has_code('nocode') as saved
  union all select 2, pg_temp.said(pg_temp.make_code('nocode', 'x2', null)), pg_temp.has_code('nocode')
  union all select 3, pg_temp.said(pg_temp.make_code('waits', 'x3')), pg_temp.has_code('waits')
  union all select 4, pg_temp.said(pg_temp.make_code('over', 'x4')), pg_temp.has_code('over')
  union all select 5, pg_temp.said(pg_temp.make_code('way', 'x5')), pg_temp.has_code('way');
select is(
  (select string_agg(said || ' ' || saved, ', ' order by n) from refused),
  'other_browser false, other_browser false, waiting false, stopped false, taken false',
  'Given another browser, no cookie, a link that waits, is over or is on its way, when a code is asked for, then none is made and the view says the state');

select pg_temp.ready('twice'), pg_temp.ready('late'), pg_temp.ready('newer');
select pg_temp.take('bea', 'b', 'twice-code');
create temp table twice_before as select pg_temp.rows_of('twice') as before;
select pg_temp.value_of($q$update dispatch.job_links set pass_code_ends_at = now() - interval '1 second'
  where token_hash = sha256('late-link') returning 'moved'$q$);
select pg_temp.make_code('newer', 'newer-second');
select is(
  concat_ws(', ',
    pg_temp.said(pg_temp.take('bea', 'b', 'twice-code')), pg_temp.said(pg_temp.look('bea', 'twice-code')),
    pg_temp.passes('twice'), (select (before = pg_temp.rows_of('twice'))::text from twice_before),
    pg_temp.said(pg_temp.take('bea', 'b', 'late-code')), pg_temp.said(pg_temp.look('bea', 'late-code')),
    pg_temp.said(pg_temp.page('late')),
    pg_temp.said(pg_temp.take('bea', 'b', 'newer-code')), pg_temp.said(pg_temp.page('newer')),
    pg_temp.passes('late'), pg_temp.passes('newer')),
  'code_ended, code_ended, 1, true, code_ended, code_ended, taken, code_ended, taken, 0, 0',
  'Given the code, when it is used twice, after 30 minutes, or after a newer one was made, then `code_ended`, and the job stays on the page');

select pg_temp.ready(t) from unnest(array['back', 'canceled', 'given', 'closed', 'renewed']) t;
select pg_temp.as('olive', format('select dispatch.take_back_job(%L, %L)', pg_temp.id('a'), pg_temp.id('back')));
select pg_temp.as('olive', format('select jobs.cancel_job(%L, %L, ''Customer left'')', pg_temp.id('a'), pg_temp.id('canceled')));
select pg_temp.value_of(format('select dispatch.hand_back_as(%L, %L, (select tech_id from jobs.jobs where id = %L), ''Car'')',
  pg_temp.id('a'), pg_temp.id('given'), pg_temp.id('given')));
update jobs.jobs set status = 'on_the_way' where id = pg_temp.id('closed');
update jobs.jobs set status = 'arrived' where id = pg_temp.id('closed');
update jobs.jobs set status = 'done', closed_at = now(), closed_by = tech_id where id = pg_temp.id('closed');
select pg_temp.as('olive', format('select dispatch.renew_link(%L, %L, %L, sha256(''renewed-2''))',
  pg_temp.id('a'), pg_temp.id('renewed'), (select id from dispatch.job_links where job_id = pg_temp.id('renewed'))));
select is(
  (select string_agg(concat_ws(' ', t, pg_temp.said(pg_temp.look('bea', t || '-code')),
            pg_temp.said(pg_temp.take('bea', 'b', t || '-code')), pg_temp.passes(t)), ', ' order by n)
     from unnest(array['back', 'canceled', 'given', 'closed', 'renewed']) with ordinality x(t, n)),
  'back code_ended code_ended 0, canceled code_ended code_ended 0, given code_ended code_ended 0, closed code_ended code_ended 0, renewed code_ended code_ended 0',
  'Given the job was taken back, canceled, given back, closed or sent with a new link, when the code is used, then `code_ended`');

select pg_temp.ready('started');
select pg_temp.call(null, $q$select dispatch.move_job_link(sha256('started-link'), sha256('phone'), 'on_the_way')$q$);
create temp table started as select pg_temp.rows_of('started') as before;
create temp table started_said as
  select pg_temp.said(pg_temp.look('bea', 'started-code')) as looked, pg_temp.said(pg_temp.take('bea', 'b', 'started-code')) as taken;
select is(
  (select concat_ws(', ', looked, taken, (before = pg_temp.rows_of('started'))::text, pg_temp.passes('started')) from started, started_said),
  'job_started, job_started, true, 0',
  'Given I''m on my way was pressed on the page, when the code is looked at or used, then `job_started` and nothing changes');

-- The copy

-- B already has jobs, so its next number is not A's.
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('bcust'), pg_temp.id('b'), '+15556615555', 'Own Customer', '1 Own St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  values (pg_temp.id('bjob'), pg_temp.id('b'), pg_temp.id('bcust'), pg_temp.id('b rekey'), '1 Own St', pg_temp.id('bea'));

select pg_temp.ready('full');
create temp table a_before as select pg_temp.rows_of('full') as before,
  (select j.number from jobs.jobs j where j.id = pg_temp.id('full')) as number;
create temp table seen_log as select id from audit.log;
select pg_temp.take('bea', 'b', 'full-code');
create temp table new_log as select * from audit.log l where not exists (select 1 from seen_log s where s.id = l.id);

select is(
  (select concat_ws(' ', (c.address, c.scheduled_at, c.urgent, c.notes, c.custom_fields, c.quoted_price_cents,
            c.tax_basis_points, c.duration_minutes) is not distinct from
          (s.address, s.scheduled_at, s.urgent, s.notes, s.custom_fields, s.quoted_price_cents,
            s.tax_basis_points, s.duration_minutes),
          (select (p.city, p.postal_code, p.lat, p.lng) = ('Austin', '78702', 30.26, -97.71) from jobs.job_places p where p.job_id = c.id),
          c.number = (select number + 1 from jobs.jobs where id = pg_temp.id('bjob')),
          c.business_id = pg_temp.id('b'), c.status, c.tech_id is null, c.created_by = pg_temp.id('bea'),
          c.lead_source is null, c.job_percent is null,
          (select u.email is null from customers.customers u where u.id = c.customer_id))
     from jobs.jobs s, jobs.jobs c where s.id = pg_temp.id('full') and c.id = pg_temp.copy('full')),
  't t t t new t t t t t',
  'Given a job with a type, length, time, address, place, notes, answers, price, tax rate and urgent, when it is copied, then the copy has the same, its own number, and no lead source, job percent or email');

-- What must not cross, each on its own.
create function pg_temp.rows_of_b() returns text language sql as $$
  select concat_ws(' ', (select string_agg(j::text, ' ') from jobs.jobs j where j.business_id = pg_temp.id('b')),
    (select string_agg(c::text, ' ') from customers.customers c where c.business_id = pg_temp.id('b')),
    (select string_agg(p::text, ' ') from jobs.job_places p where p.business_id = pg_temp.id('b')),
    (select string_agg(t::text, ' ') from jobs.job_types t where t.business_id = pg_temp.id('b')))
$$;
create function pg_temp.crossed(pattern text) returns text language sql as $$
  select case when pg_temp.copy('full') is null then 'no copy' else (pg_temp.rows_of_b() ~ pattern)::text end
$$;
select is(pg_temp.crossed('grace@example\.com'), 'false', 'The customer''s email never reaches the receiver');
select is(pg_temp.crossed('yelp'), 'false', 'The sender''s lead source never reaches the receiver');
select is(pg_temp.crossed(pg_temp.id('full')::text), 'false', 'The id of the sender''s job is in no row of the receiver');
select is(pg_temp.crossed(pg_temp.id('grace')::text), 'false', 'The id of the sender''s customer is in no row of the receiver');
select is(pg_temp.crossed(pg_temp.id('a rekey')::text), 'false', 'The id of the sender''s job type is in no row of the receiver');
select is(pg_temp.crossed((select user_id::text from identity.outside_techs where business_id = pg_temp.id('a') and name = 'Rosa')),
  'false', 'The outside person the sender saved is in no row of the receiver''s jobs');
select is(
  (select concat_ws(' ', s.status, (s.tech_id is not null)::text, s.number = a_before.number,
            (select u.email from customers.customers u where u.id = s.customer_id))
     from a_before, jobs.jobs s where s.id = pg_temp.id('full'))
    || ' ' || pg_temp.passes('full'),
  'accepted true t grace@example.com 1',
  'The sender keeps its job, accepted, and its customer with the email');
select is(
  case when pg_temp.copy('full') is null then 'no copy' else concat_ws(' ',
    (select count(*) from new_log where business_id = pg_temp.id('a') and actor_user_id = pg_temp.id('bea')),
    (select count(*) from new_log l where l.business_id = pg_temp.id('a') and l::text ~ concat_ws('|',
       pg_temp.id('b'), pg_temp.id('bea'), pg_temp.copy('full'))),
    (select count(*) > 0 from new_log where business_id = pg_temp.id('a'))) end,
  '0 0 t',
  'The sender''s audit log never names a user, the business or the job of the receiver');
select is(
  case when pg_temp.copy('full') is null then 'no copy' else
    (select count(*)::text from new_log l where l.business_id = pg_temp.id('b') and l::text ~ concat_ws('|',
       pg_temp.id('a'), pg_temp.id('full'), pg_temp.id('grace'), pg_temp.id('olive'))) end,
  '0',
  'The receiver''s audit log never names the sender, its job, its customer or its people');
create temp table a_reads as
  select concat_ws(' ', pg_temp.as('olive', format('select jobs.job_detail(%L, %L)', pg_temp.id('a'), pg_temp.id('full'))),
    pg_temp.as('olive', format('select dispatch.job_links_of(%L, %L)', pg_temp.id('a'), pg_temp.id('full')))) as seen;
select is(
  case when pg_temp.copy('full') is null then 'no copy' else
    (select (seen ~ concat_ws('|', pg_temp.id('b'), pg_temp.id('bea'), pg_temp.copy('full'), 'North Key', 'Bea'))::text from a_reads) end,
  'false',
  'The sender''s job and links tell no id, number or name of the receiver in part a');

select pg_temp.ready('same'), pg_temp.ready('other', 'safe'), pg_temp.ready('noname', 'gate'), pg_temp.ready('again', 'gate');
select pg_temp.take('bea', 'b', t || '-code') from unnest(array['same', 'other', 'noname']) t;
create function pg_temp.type_of(tag text) returns text language sql as $$
  select concat_ws(' ', t.name, t.icon, t.fields -> 0 ->> 'key', t.deleted_at is not null,
      case when t.replaced_by is null then 'alone' when t.replaced_by = pg_temp.id('b ' || lower(t.name)) then 'points' else 'elsewhere' end,
      t.business_id = pg_temp.id('b'),
      -- In the app's list of types (which has the receiver's own ones): 't f'.
      (select concat_ws(' ', l.list ~ pg_temp.id('b rekey')::text, l.list ~ t.id::text)
         from (select pg_temp.as('bea', format('select jobs.list_job_types(%L)', pg_temp.id('b')))::text as list) l))
    from jobs.jobs j join jobs.job_types t on t.id = j.job_type_id where j.id = pg_temp.copy(tag)
$$;
create function pg_temp.listed(tag text) returns text language sql as $$
  select pg_temp.call(pg_temp.id('bea'), format('select to_jsonb(count(*)) from jobs.job_types where id =
    (select job_type_id from jobs.jobs where id = %L)', pg_temp.copy(tag)), 'authenticated')::text
$$;
select is(
  concat_ws(', ', (select (job_type_id = pg_temp.id('b rekey'))::text from jobs.jobs where id = pg_temp.copy('same')),
    pg_temp.type_of('other'), pg_temp.listed('other'), pg_temp.type_of('noname'), pg_temp.listed('noname')),
  'true, Safe lock brand t points t t f, 0, Gate car gate t alone t t f, 0',
  'Given a job type the receiver has with the same name and questions, when it is copied, then that type is used; else a hidden type keeps the sender''s name, icon and questions, points to the receiver''s type of that name, and is in no list of job types');

select is(
  concat_ws(' ', pg_temp.value_of(format('select jobs.percent_now(%L, %L)::text', pg_temp.id('b'), pg_temp.copy('other'))),
    pg_temp.value_of(format('select jobs.percent_now(%L, %L)::text', pg_temp.id('b'), pg_temp.copy('noname')))),
  '25 45',
  'Given a hidden type that points to a type with its own percent, when the percent of the copy is read, then it is that one, else the business''s');

select pg_temp.take('bea', 'b', 'again-code');
select is(
  concat_ws(' ', (select (x.job_type_id = y.job_type_id)::text from jobs.jobs x, jobs.jobs y
                   where x.id = pg_temp.copy('noname') and y.id = pg_temp.copy('again')),
    (select count(*) from jobs.job_types where business_id = pg_temp.id('b') and name = 'Gate')),
  'true 1',
  'Given a second copy of the same type, when it is made, then the hidden type is used again');

-- The wall

-- What a statement fails with: "JV409 passed_job". 'done' when it went through.
create function pg_temp.wall(statement text, as_role text default null, person text default null) returns text
language plpgsql as $$
declare
  why text;
  detail text;
  answer text;
begin
  if pg_temp.copy('full') is null then
    return 'no copy';
  end if;
  if person is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  end if;
  begin
    if as_role is not null then
      execute format('set local role %I', as_role);
    end if;
    execute statement;
    answer := 'done';
    raise exception 'undo';
  exception when others then
    get stacked diagnostics why = returned_sqlstate, detail = pg_exception_detail;
    if answer is null then
      answer := concat_ws(' ', why, nullif(detail, ''));
    end if;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return answer;
end
$$;
create function pg_temp.copy_row() returns text language sql as $$
  select concat_ws(' ', (select j::text from jobs.jobs j where j.id = pg_temp.copy('full')),
    (select p::text from jobs.job_places p where p.job_id = pg_temp.copy('full')))
$$;
create temp table walled as select pg_temp.copy_row() as before;
-- Do it now needs an accepted job: it is in passed-jobs.routes.db.test.ts.
create temp table writers (n int, door text, statement text);
insert into writers values
  (1, 'edit', format('select jobs.edit_job(%L, %L, ''{"notes": "changed"}'')', pg_temp.id('b'), pg_temp.copy('full'))),
  (3, 'assign', format('select dispatch.assign_job(%L, %L, %L)', pg_temp.id('b'), pg_temp.copy('full'), pg_temp.id('ben'))),
  (4, 'offer', format('select dispatch.send_offers(%L, %L, array[%L]::uuid[], null)', pg_temp.id('b'), pg_temp.copy('full'), pg_temp.id('ben'))),
  (5, 'link', format('select dispatch.send_link(%L, %L, null, ''Sam'', ''+15556619102'', 30::smallint, sha256(''wall''))', pg_temp.id('b'), pg_temp.copy('full'))),
  (6, 'cancel', format('select jobs.cancel_job(%L, %L, ''No'')', pg_temp.id('b'), pg_temp.copy('full'))),
  (7, 'percent', format('select jobs.set_job_percent(%L, %L, 10::smallint)', pg_temp.id('b'), pg_temp.copy('full')));
select is(
  concat_ws(', ',
    (select string_agg(door || ' ' || pg_temp.wall(statement, 'jovi_api', 'bea'), ', ' order by n) from writers),
    'any ' || pg_temp.wall(format('update jobs.jobs set notes = ''x'' where id = %L', pg_temp.copy('full'))),
    'place ' || pg_temp.wall(format('update jobs.job_places set city = ''Elsewhere'' where job_id = %L', pg_temp.copy('full'))),
    'estimate ' || pg_temp.wall(format('insert into jobs.estimates (business_id, job_id, number, version, status, tax_basis_points,
      valid_days, subtotal_cents, tax_cents, total_cents, created_by) values (%L, %L, 1001, 1, ''draft'', 0, 30, 0, 0, 0, %L)',
      pg_temp.id('b'), pg_temp.copy('full'), pg_temp.id('bea'))),
    'invoice ' || pg_temp.wall(format('insert into documents.invoices (business_id, job_id, number, version, status, tax_basis_points,
      subtotal_cents, tax_cents, total_cents, created_by) values (%L, %L, 1001, 1, ''draft'', 0, 0, 0, 0, %L)',
      pg_temp.id('b'), pg_temp.copy('full'), pg_temp.id('bea'))),
    'receipt ' || pg_temp.wall(format('insert into messaging.receipt_sends (business_id, job_id, sent_at) values (%L, %L, now())',
      pg_temp.id('b'), pg_temp.copy('full'))),
    'saved ' || (select (before <> pg_temp.copy_row())::text from walled)),
  'edit JV409 passed_job, assign JV409 passed_job, offer JV409 passed_job, link JV409 passed_job, cancel JV409 passed_job, percent JV409 passed_job, any JV409 passed_job, place JV409 passed_job, estimate JV409 passed_job, invoice JV409 passed_job, receipt JV409 passed_job, saved false',
  'Given a copy, when any function `jovi_api` may call tries to change its row, then it is refused and nothing is saved');

-- As `wall`, after anyone set a setting: any role can, so it must open nothing.
create function pg_temp.flag_wall(flag text, value text, statement text, as_role text default null, person text default null)
returns text language plpgsql as $$
declare
  answer text;
begin
  perform set_config(flag, coalesce(value, ''), true);
  answer := pg_temp.wall(statement, as_role, person);
  perform set_config(flag, '', true);
  return answer;
end
$$;
-- As `wall`, with the wall open as the owner's functions open it.
create function pg_temp.open_wall(statement text) returns text language sql as $$
  select pg_temp.wall(format('do $do$ begin perform jobs.start_copying(%L); %s; end $do$', pg_temp.copy('full'), statement))
$$;
select is(
  concat_ws(', ',
    (select string_agg(door || ' ' || pg_temp.flag_wall('jobs.copying', pg_temp.copy('full')::text, statement, 'jovi_api', 'bea'), ', ' order by n)
       from writers where door in ('edit', 'cancel')),
    'row ' || pg_temp.flag_wall('jobs.copying', pg_temp.copy('full')::text,
      format('update jobs.jobs set notes = ''x'' where id = %L', pg_temp.copy('full'))),
    'place ' || pg_temp.flag_wall('jobs.copying', pg_temp.copy('full')::text,
      format('update jobs.job_places set city = ''x'' where job_id = %L', pg_temp.copy('full'))),
    'open ' || pg_temp.open_wall(format('update jobs.jobs set notes = ''x'' where id = %L', pg_temp.copy('full'))),
    'other ' || pg_temp.open_wall(format('update jobs.jobs set notes = ''x'' where id = %L', pg_temp.copy('same'))),
    'never ' || pg_temp.open_wall(format('update jobs.jobs set is_copy = false where id = %L', pg_temp.copy('full'))),
    'left ' || pg_temp.value_of('select count(*)::text from jobs.copying'),
    (select string_agg(r || ' ' || what, ', ')
       from unnest(array['public', 'anon', 'authenticated', 'service_role', 'jovi_api']) r,
            lateral (select p from unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
                      where has_table_privilege(r, to_regclass('jobs.copying'), p)
                     union all
                     select f from unnest(array['jobs.start_copying(uuid)', 'jobs.stop_copying()']) f
                      where has_function_privilege(r, to_regprocedure(f), 'EXECUTE')) x(what))),
  'edit JV409 passed_job, cancel JV409 passed_job, row JV409 passed_job, place JV409 passed_job, open done, other JV409 passed_job, never JV409 passed_job, left 0',
  'Given a setting named like the open mark, when `jovi_api` sets it and calls a door, then the copy stays shut: only the mark in `jobs.copying` opens it, for one copy, and no role may write that');

-- As `wall`, with the mark of an erase open (B843), or the SQLSTATE when it can't be opened.
create function pg_temp.erase_wall(statement text, as_role text default null, person text default null) returns text
language plpgsql as $$
declare
  answer text;
begin
  execute 'select platform.open_mark(''jobs.erasing'', null)';
  answer := pg_temp.wall(statement, as_role, person);
  execute 'select platform.close_mark(''jobs.erasing'')';
  return answer;
exception when others then
  return sqlstate;
end
$$;
create function pg_temp.copy_with(changes text) returns text language sql as $$
  select format('update jobs.jobs set %s where id = %L', changes, pg_temp.copy('full'))
$$;
select is(
  concat_ws(', ',
    'edit ' || pg_temp.erase_wall((select statement from writers where door = 'edit'), 'jovi_api', 'bea'),
    'half ' || pg_temp.erase_wall(pg_temp.copy_with('notes = null')),
    'words ' || pg_temp.erase_wall(pg_temp.copy_with($q$address = 'erased', notes = 'x', custom_fields = '{}', cancel_reason = null$q$)),
    'more ' || pg_temp.erase_wall(pg_temp.copy_with($q$address = 'erased', notes = null, custom_fields = '{}', cancel_reason = null, quoted_price_cents = 1$q$)),
    'erase ' || pg_temp.erase_wall(pg_temp.copy_with($q$address = 'erased', notes = null, custom_fields = '{}', cancel_reason = null$q$)),
    'door ' || pg_temp.wall(format('select jobs.erase_customer_details(%L, (select customer_id from jobs.jobs where id = %L))',
      pg_temp.id('b'), pg_temp.copy('full')))),
  'edit JV409 passed_job, half JV409 passed_job, words JV409 passed_job, more JV409 passed_job, erase done, door done',
  'Given the mark of an erase, when a copy changes, then only to what an erase leaves: no address, notes, answers or reason, and nothing else');
select is(
  pg_temp.flag_wall('jobs.erasing', 'on',
    pg_temp.copy_with($q$address = 'erased', notes = null, custom_fields = '{}', cancel_reason = null$q$)),
  'JV409 passed_job',
  'Given `jobs.erasing` set as a setting, when a copy changes to exactly what an erase leaves, then it is refused (JV409)');

select is(
  concat_ws(' ',
    pg_temp.as('bea', format('select jobs.edit_job(%L, %L, ''{"notes": "Bring keys"}'')', pg_temp.id('b'), pg_temp.id('bjob'))) ->> 'outcome',
    pg_temp.as('bea', format('select dispatch.assign_job(%L, %L, %L)', pg_temp.id('b'), pg_temp.id('bjob'), pg_temp.id('ben'))) ->> 'error' is null,
    (pg_temp.as('bea', format('select jobs.create_estimate(%L, %L, ''{"lines": [], "tax_basis_points": 0, "valid_days": 30}'')', pg_temp.id('b'), pg_temp.id('bjob'))) ->> 'error') is distinct from 'JV409',
    pg_temp.value_of(format('select is_copy::text from jobs.jobs where id = %L', pg_temp.id('bjob')))),
  'edited t t false',
  'Given a normal job, when the same doors are used, then nothing changed');

-- Permissions

select pg_temp.ready('rights');
select is(
  (select string_agg(who || ' ' || pg_temp.said(pg_temp.take(who, 'b', 'rights-code')), ', ' order by n)
     from unnest(array['hal', 'mae', 'ben', 'cy', 'nia']) with ordinality x(who, n))
    || ' ' || pg_temp.passes('rights'),
  'hal error 42501, mae error 42501, ben error 42501, cy error 42501, nia error 42501 0',
  'Given a caller without `job.assign` or without `team.manage` in the business, when they put the job in it, then 403; a member of neither, 404');

create temp table meg_took as select pg_temp.said(pg_temp.take('meg', 'b', 'rights-code')) as said;
create function pg_temp.repeat(who text) returns text language sql as $$
  select pg_temp.said(pg_temp.as(who, format('select dispatch.taken_pass(%L, %L)', pg_temp.id('b'), pg_temp.copy('rights'))))
$$;
create temp table had as select pg_temp.repeat('meg') as said;
delete from identity.role_permissions where role_id = pg_temp.id('b both') and permission_key = 'team.manage';
select pg_temp.ready('gone');
select is(
  concat_ws(', ', (select (said !~ '^error')::text from had), pg_temp.repeat('meg'),
    pg_temp.said(pg_temp.take('meg', 'b', 'gone-code')), pg_temp.passes('gone')),
  'true, error 42501, error 42501, 0',
  'Given a right taken away after the token was made, when they take or repeat a take, then 403');

select is(
  concat_ws(', ',
    pg_temp.said(pg_temp.as('cy', format('select dispatch.taken_pass(%L, %L)', pg_temp.id('c'), pg_temp.copy('full')))),
    pg_temp.as('cy', format('select jobs.job_detail(%L, %L)', pg_temp.id('c'), pg_temp.copy('full'))) ->> 'outcome',
    pg_temp.as('cy', format('select jobs.job_detail(%L, %L)', pg_temp.id('c'), pg_temp.id('full'))) ->> 'outcome',
    pg_temp.said(pg_temp.as('cy', format('select dispatch.taken_pass(%L, %L)', pg_temp.id('b'), pg_temp.copy('full'))))),
  'not_found, not_found, not_found, error 42501',
  'Given a third business, when it uses the id of the copy, the sender''s job or the link, then 404');

create temp table cores (n int, name text, statement text);
insert into cores values
  (1, 'table', 'select to_jsonb(count(*)) from dispatch.passes'),
  (2, 'pass_of_code', 'select to_jsonb(dispatch.pass_of_code(sha256(''x'')))'),
  (3, 'hold_live_business', format('select to_jsonb(identity.hold_live_business(%L))', pg_temp.id('b'))),
  (4, 'hold_partner', format('select to_jsonb(identity.hold_partner(%L, %L))', pg_temp.id('a'), pg_temp.id('cy'))),
  (5, 'set_partner', format('select to_jsonb(identity.set_partner(%1$L, %2$L, %3$L))', pg_temp.id('a'), pg_temp.id('cy'), pg_temp.id('b'))),
  (6, 'make_passed', format('select to_jsonb(customers.make_passed(%L, ''x'', ''+15556610000''))', pg_temp.id('b'))),
  (7, 'copy_job', format('select to_jsonb(jobs.copy_job(%1$L, %2$L, %3$L, %2$L, %4$L))', pg_temp.id('a'), pg_temp.id('full'), pg_temp.id('b'), pg_temp.id('bea')));
select is(
  (select string_agg(concat_ws(' ', name, pg_temp.call(pg_temp.id('bea'), statement, 'jovi_api') ->> 'error',
            pg_temp.call(pg_temp.id('bea'), statement, 'authenticated') ->> 'error'), ', ' order by n) from cores),
  'table 42501 42501, pass_of_code 42501 42501, hold_live_business 42501 42501, hold_partner 42501 42501, set_partner 42501 42501, make_passed 42501 42501, copy_job 42501 42501',
  'Given `jovi_api` or `authenticated`, when they read `dispatch.passes` or call a core, then 42501');

select is(
  concat_ws(', ',
    pg_temp.call(pg_temp.id('olive'), 'select dispatch.make_pass_code(sha256(''x''), sha256(''y''), sha256(''z''))') ->> 'error',
    pg_temp.call(null, 'select dispatch.look_at_pass(sha256(''x''))') ->> 'error',
    pg_temp.call(null, format('select dispatch.take_pass(%L, sha256(''x''))', pg_temp.id('b'))) ->> 'error',
    pg_temp.call(null, format('select dispatch.taken_pass(%L, %L)', pg_temp.id('b'), pg_temp.id('full'))) ->> 'error'),
  '42501, 42501, 42501, 42501',
  'Given a signed-in caller at `make_pass_code`, or no caller at look and take, when it is called, then 42501');

select * from finish();
rollback;
