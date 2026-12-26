-- B656: the close of the job behind a link, in the database: the money, who did it, what is left to read
-- after it and for how long, and who may ask. Spec: agent-os/specs/2026-12-25-2200-job-by-link/b656.md
-- ("Database (part A)"). What the check shows and when it asks again: job-link-close.test.ts. Two calls at
-- once: job-link-page.repo.db.test.ts. The job before it is closed: job_link_details.sql.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b656 close ' || name)::uuid $$;

-- Key Pro: Olive owns it.
insert into auth.users (id, phone, phone_confirmed_at) values (pg_temp.id('olive'), '+15556560101', now());
insert into identity.users (id, phone, name) values (pg_temp.id('olive'), '+15556560101', 'Olive');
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
   '[{"key": "brand", "label": "Lock brand", "type": "text", "required": false}]');
insert into customers.customers (id, business_id, phone, name, last_address, job_count, email) values
  (pg_temp.id('cust'), pg_temp.id('a'), '+15551656101', 'Grace Kim', '7 Cedar Ct', 1, 'grace@example.com');

create function pg_temp.jobs(tags text[]) returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, urgent, notes,
                         quoted_price_cents, custom_fields)
  select pg_temp.id(tag), pg_temp.id('a'), pg_temp.id('cust'), pg_temp.id('type'), '7 Cedar Ct',
         pg_temp.id('olive'), true, 'Gate code 4417', 18500, '{"brand": "Schlage"}'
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
-- The same as the database owner, for a core no role may call.
create function pg_temp.core(statement text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute statement into answer;
  return coalesce(answer, 'null'::jsonb);
exception when others then
  return jsonb_build_object('error', sqlstate);
end
$$;

create function pg_temp.short_outcome(answer jsonb) returns text language sql as
  $$ select coalesce(answer ->> 'outcome', 'error ' || (answer ->> 'error')) $$;

-- What Olive does. Rosa's phone ends with 9101, Sam's with 9102, Tess's with 9103.
create function pg_temp.digits(name text) returns text language sql immutable as
  $$ select case name when 'Rosa' then '9101' when 'Sam' then '9102' else '9103' end $$;
create function pg_temp.send(job text, token text, name text default 'Rosa') returns jsonb language sql as $$
  select pg_temp.as_olive(format(
    'select to_jsonb(dispatch.send_link(%L, %L, null, %L, %L, 50::smallint, sha256(%L)))',
    pg_temp.id('a'), pg_temp.id(job), name, '+1555656' || pg_temp.digits(name), token))
$$;
create function pg_temp.renew(job text, old_token text, token text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select dispatch.renew_link(%L, %L, %L, sha256(%L))', pg_temp.id('a'), pg_temp.id(job),
    (select id from dispatch.job_links where token_hash = sha256(old_token::bytea)), token))
$$;
create function pg_temp.take_back(job text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select dispatch.take_back_job(%L, %L)', pg_temp.id('a'), pg_temp.id(job)))
$$;
create function pg_temp.cancel(job text) returns jsonb language sql as $$
  select pg_temp.as_olive(format('select jobs.cancel_job(%L, %L, ''Customer changed their mind'')',
           pg_temp.id('a'), pg_temp.id(job)))
$$;
create function pg_temp.owner_closes(job text, money jsonb) returns text language sql as $$
  select pg_temp.short_outcome(pg_temp.as_olive(format('select jobs.close_job(%L, %L, ''done'', %L, null)',
           pg_temp.id('a'), pg_temp.id(job), money)))
$$;
create function pg_temp.settle(job text) returns text language sql as $$
  select pg_temp.short_outcome(pg_temp.as_olive(format('select ledger.close_settlement(%L, %L)', pg_temp.id('a'),
           (select tech_id from jobs.jobs where id = pg_temp.id(job)))))
$$;
-- The money as the API sends it: paid in cash, 50%, `parts` of the tech's own.
create function pg_temp.money(amount int, parts int default 0, paid_to text default 'tech', rate int default null,
                              shares_tax boolean default false) returns jsonb language sql as $$
  select jsonb_build_object(
           'amount_cents', amount, 'payment_method', 'cash', 'paid_to', paid_to, 'tech_percent', 50,
           'parts', case when parts = 0 then '[]'::jsonb else jsonb_build_array(jsonb_build_object(
                      'name', 'Parts', 'quantity', 1, 'cost_cents', parts, 'paid_by', 'tech')) end,
           'tax_basis_points', rate, 'tax_cents', tax, 'tech_shares_tax', shares_tax,
           'tech_share_cents', keep, 'business_share_cents', amount - keep,
           'balance_change_cents', case paid_to when 'tech' then keep - amount - coalesce(tax, 0) else keep end)
    from (select (amount * rate + 5000) / 10000 as tax) t,
         lateral (select (amount - parts + case when shares_tax then coalesce(tax, 0) else 0 end) / 2 + parts as keep) k
$$;
-- A new amount for a job at 50% that was paid to the tech.
create function pg_temp.correct(job text, amount int, parts int default 0, reason text default 'Typed wrong') returns text
language sql as $$
  select pg_temp.short_outcome(pg_temp.as_olive(format('select jobs.correct_amount(%L, %L, %L)', pg_temp.id('a'),
           pg_temp.id(job), pg_temp.money(amount, parts) || jsonb_build_object('reason', reason))))
$$;
-- Every step from where the job is up to `status`, as the database owner.
create function pg_temp.walk(job text, status text) returns void language plpgsql as $$
declare
  steps text[] := array['accepted', 'on_the_way', 'arrived'];
  step text;
begin
  foreach step in array steps loop
    continue when array_position(steps, step) <=
                  (select array_position(steps, j.status) from jobs.jobs j where j.id = pg_temp.id(job));
    update jobs.jobs j set status = step where j.id = pg_temp.id(job);
    exit when step = walk.status;
  end loop;
end
$$;
-- The job was closed `ago`. A closed job refuses another time, so its triggers are off for this.
create function pg_temp.closed_ago(job text, ago interval) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;
  update jobs.jobs set closed_at = now() - ago where id = pg_temp.id(job);
  set local session_replication_role = origin;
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
create function pg_temp.look(token text, browser text default 'phone') returns jsonb language sql as $$
  select pg_temp.call(null, format('select dispatch.close_view_job_link(sha256(%L), sha256(%L))', token, browser))
$$;
create function pg_temp.close(token text, money jsonb, browser text default 'phone') returns jsonb language sql as $$
  select pg_temp.call(null, format('select dispatch.close_job_link(sha256(%L), sha256(%L), %L::jsonb)', token, browser, money))
$$;
-- New jobs `tags`, each with the link `<tag>-1`, taken in the browser "phone". `arrived`: and they are there.
create function pg_temp.taken(tags text[], name text default 'Rosa') returns void language sql as $$
  select pg_temp.jobs(tags);
  select pg_temp.send(tag, tag || '-1', name) from unnest(tags) tag;
  select pg_temp.accept(tag || '-1', 'phone', pg_temp.digits(name)) from unnest(tags) tag;
$$;
create function pg_temp.arrived(tags text[], name text default 'Rosa') returns void language sql as $$
  select pg_temp.taken(tags, name);
  select pg_temp.walk(tag, 'arrived') from unnest(tags) tag;
$$;

-- An answer in short: "taken arrived" with the job's status in it, "done", or "error 42883".
create function pg_temp.short(answer jsonb) returns text language sql as $$
  select coalesce('error ' || (answer ->> 'error'),
                  concat_ws(' ', answer ->> 'state', answer -> 'job' ->> 'status'), 'nothing')
$$;
-- "15000 7500 -7500": the amount, what the tech keeps and the move, as the answer has them.
create function pg_temp.told(answer jsonb) returns text language sql as $$
  select concat_ws(' ', answer -> 'money' ->> 'amount_cents', answer -> 'money' ->> 'tech_share_cents',
                   answer -> 'money' ->> 'balance_change_cents')
$$;
-- The key is there and says null: an answer of before B656 has no key at all.
create function pg_temp.no_money(answer jsonb) returns boolean language sql as
  $$ select coalesce(answer -> 'money' = 'null'::jsonb, false) $$;
-- Anything of the customer or the job that a person typed or picked.
create function pg_temp.tells(answer jsonb) returns boolean language sql as
  $$ select answer::text ~* 'Grace|Kim|1656101|example\.com|Cedar|4417|Schlage|18500|Rekey' $$;

-- "15000 1200 6900 8100 -6900 x1": the amount, its parts, both shares, the job's ledger lines and how many.
create function pg_temp.saved(job text) returns text language sql as $$
  select concat_ws(' ', j.amount_cents, (select coalesce(sum(p.cost_cents), 0) from jobs.job_parts p where p.job_id = j.id),
                   j.business_share_cents, j.tech_share_cents, sum(e.cents), 'x' || count(e.id))
    from jobs.jobs j left join ledger.entries e on e.job_id = j.id
   where j.id = pg_temp.id(job) and j.status = 'done'
   group by j.id
$$;
-- Every row a close could change, to prove that nothing did.
create function pg_temp.rows_of(job text) returns text language sql as $$
  select concat_ws(' ', (select j::text from jobs.jobs j where j.id = pg_temp.id(job)),
    (select string_agg(o::text, ' ' order by o.id) from dispatch.job_offers o where o.job_id = pg_temp.id(job)),
    (select string_agg(l::text, ' ' order by l.id) from dispatch.job_links l where l.job_id = pg_temp.id(job)),
    (select string_agg(p::text, ' ' order by p.line) from jobs.job_parts p where p.job_id = pg_temp.id(job)),
    (select string_agg(e::text, ' ' order by e.id) from ledger.entries e where e.job_id = pg_temp.id(job)),
    (select count(*) from jobs.job_events e where e.job_id = pg_temp.id(job)),
    (select count(*) from messaging.notifications n where n.job_id = pg_temp.id(job)),
    (select count(*) from messaging.review_requests r where r.job_id = pg_temp.id(job)),
    (select count(*) from platform.outbox o where o.payload::text like '%' || pg_temp.id(job)::text || '%'))
$$;

-- The money

select pg_temp.arrived(array['cash', 'office', 'zero', 'loss', 'tax', 'tax-split']);
create temp table paid as
  select n, job, pg_temp.short(pg_temp.close(job || '-1', money)) as said
    from (values (1, 'cash', pg_temp.money(15000, 1200)), (2, 'office', pg_temp.money(15000, 1200, 'business')),
                 (3, 'zero', pg_temp.money(0)), (4, 'loss', pg_temp.money(0, 1200)),
                 (5, 'tax', pg_temp.money(15000, 1200, 'tech', 825)),
                 (6, 'tax-split', pg_temp.money(15000, 1200, 'tech', 825, true))) x(n, job, money);
select results_eq(
  $$select job, said, pg_temp.saved(job) from paid where n <= 2 order by n$$,
  $$values ('cash', 'done', '15000 1200 6900 8100 -6900 x1'), ('office', 'done', '15000 1200 6900 8100 8100 x1')$$,
  'Given $150.00 in cash with the tech, or the money at the business, $12.00 of their own parts and 50%, when it is closed, then they give $69.00, or the business owes them $81.00'
);
select results_eq(
  $$select job, said, pg_temp.saved(job) from paid where n in (3, 4) order by n$$,
  $$values ('zero', 'done', '0 0 0 0 0 x1'), ('loss', 'done', '0 1200 -600 600 600 x1')$$,
  'Given $0.00 paid and no parts, when it is closed with a percent, then nobody owes anything, and there is still one ledger line, of $0.00; with $12.00 of own parts the business gives $6.00'
);
select results_eq(
  $$select job, said, pg_temp.saved(job), pg_temp.page(job || '-1') -> 'money' -> 'tax_cents',
           pg_temp.page(job || '-1') -> 'money' -> 'tax_basis_points' from paid where n >= 5 order by n$$,
  $$values ('tax', 'done', '15000 1200 6900 8100 -8138 x1', '1238'::jsonb, '825'::jsonb),
           ('tax-split', 'done', '15000 1200 6281 8719 -7519 x1', '1238'::jsonb, '825'::jsonb)$$,
  'Given the business keeps the tax, or splits it, when $150.00 plus 8.25% is with the tech, then they give $81.38, or $75.19'
);

select pg_temp.taken(array['own-rate', 'own-none', 'own-zero']);
update jobs.jobs set tax_basis_points = 700 where id = pg_temp.id('own-rate');
update jobs.jobs set tax_basis_points = 0 where id = pg_temp.id('own-zero');
create temp table rates (n int, job text, start_with jsonb);
update identity.businesses set tax_basis_points = 825 where id = pg_temp.id('a');
insert into rates select n, job, pg_temp.page(job || '-1') -> 'job' -> 'start_tax_basis_points'
  from unnest(array['own-rate', 'own-none', 'own-zero']) with ordinality x(job, n);
update identity.businesses set tax_basis_points = null where id = pg_temp.id('a');
insert into rates values (4, 'neither', pg_temp.page('own-none-1') -> 'job' -> 'start_tax_basis_points');
select results_eq(
  $$select job, start_with from rates order by n$$,
  $$values ('own-rate', '700'::jsonb), ('own-none', '825'::jsonb), ('own-zero', '0'::jsonb), ('neither', 'null'::jsonb)$$,
  'Given a job with its own rate, none but a saved one, or neither, when the form starts, then its tax is the job''s, the saved one, or none; a job''s own 0 beats the saved one'
);

select pg_temp.arrived(array['looked']);
create temp table looked as select pg_temp.rows_of('looked') as before;
create temp table looked_said as select pg_temp.look('looked-1') as answer;
select results_eq(
  $$select pg_temp.short(answer), answer -> 'close' ->> 'outcome', answer -> 'close' -> 'job_percent',
           (answer -> 'close' ->> 'tech_id')::uuid = (select tech_id from jobs.jobs where id = pg_temp.id('looked')),
           answer -> 'job' -> 'customer' ->> 'name', before = pg_temp.rows_of('looked') from looked, looked_said$$,
  $$values ('taken arrived', 'ready', '50'::jsonb, true, 'Grace Kim', true)$$,
  'Given an arrived job, when they check, then the answer has the job and what the split needs, and nothing changes'
);

-- The close

select pg_temp.arrived(array['logged']);
create temp table seen_log as select id from audit.log;
create temp table logged_said as select pg_temp.close('logged-1', pg_temp.money(15000, 1200)) as answer;
create temp table new_log as select * from audit.log l where not exists (select 1 from seen_log s where s.id = l.id);
select results_eq(
  $$select pg_temp.short(answer), j.closed_by = j.tech_id,
           (select array_agg(e.user_id = j.tech_id) from jobs.job_events e where e.job_id = j.id and e.to_status = 'done'),
           (select array_agg(distinct o.name) from new_log l left join identity.outside_techs o on o.user_id = l.actor_user_id
             where l.table_name in ('jobs.jobs', 'jobs.job_parts', 'ledger.entries')),
           (select array_agg(e.created_by = j.tech_id and e.tech_id = j.tech_id) from ledger.entries e where e.job_id = j.id),
           (select count(*)::int from platform.acting_person)
      from logged_said, jobs.jobs j where j.id = pg_temp.id('logged')$$,
  $$values ('done', true, array[true], array['Rosa'], array[true], 0)$$,
  'Given an arrived job, when it is closed, then the job, its event, the audit log and the ledger line name the tech as who did it'
);

select results_eq(
  $$select (select count(*)::int from messaging.notifications
             where job_id = pg_temp.id('logged') and user_id = pg_temp.id('olive') and category = 'job_closed'),
           (select count(*)::int from messaging.review_requests where job_id = pg_temp.id('logged'))$$,
  $$values (1, 1)$$,
  'Given a done close, when the owner looks, then they got the `job_closed` notice, and the review request is planned as after any tech''s close'
);

select pg_temp.arrived(array['twice']);
create temp table twice_first as select pg_temp.short(pg_temp.close('twice-1', pg_temp.money(15000))) as said;
create temp table twice as select pg_temp.rows_of('twice') as before;
create temp table twice_said as
  select n, pg_temp.close('twice-1', money) as answer
    from (values (1, pg_temp.money(15000)), (2, pg_temp.money(2000, 500, 'business'))) x(n, money);
select results_eq(
  $$select said, (select array_agg(pg_temp.short(answer) || ' ' || pg_temp.told(answer) order by n) from twice_said),
           pg_temp.saved('twice'), before = pg_temp.rows_of('twice') from twice_first, twice$$,
  $$values ('done', array_fill('done 15000 7500 -7500'::text, array[2]), '15000 0 7500 7500 -7500 x1', true)$$,
  'Given Close twice, when both arrive, then there is one ledger line, also with other amounts the second time: the first ones stay'
);

select pg_temp.taken(array['early', 'driving']);
select pg_temp.walk('driving', 'on_the_way');
create temp table early as select n, j, pg_temp.rows_of(j) as before from unnest(array['early', 'driving']) with ordinality x(j, n);
create temp table early_said as
  select j, pg_temp.look(j || '-1') as looked, pg_temp.close(j || '-1', pg_temp.money(15000)) as closed from early;
select results_eq(
  $$select j, pg_temp.short(looked), looked -> 'close' ->> 'outcome', pg_temp.short(closed), before = pg_temp.rows_of(j)
      from early join early_said using (j) order by n$$,
  $$values ('early', 'taken accepted', 'illegal', 'taken accepted', true),
           ('driving', 'taken on_the_way', 'illegal', 'taken on_the_way', true)$$,
  'Given an accepted or on the way job, when the close is asked for, then nothing changes and the view shows the job as it is'
);

select pg_temp.arrived(array['odd']);
create temp table odd as select pg_temp.rows_of('odd') as before;
create temp table odd_said as
  select n, what, pg_temp.close('odd-1', pg_temp.money(15000, 0, 'tech', 825) || change) ->> 'error' as error
    from (values (1, 'shares', '{"tech_share_cents": 9000}'::jsonb), (2, 'move', '{"balance_change_cents": -7500}'),
                 (3, 'tax', '{"tax_cents": 1}'), (4, 'payer', '{"paid_to": "business"}'),
                 (5, 'no such payer', '{"paid_to": "customer"}')) x(n, what, change);
select results_eq(
  $$select (select array_agg(what order by n) from odd_said where error in ('22023', '23514')), before = pg_temp.rows_of('odd'),
           pg_temp.short(pg_temp.page('odd-1')) from odd$$,
  $$values (array['shares', 'move', 'tax', 'payer', 'no such payer'], true, 'taken arrived')$$,
  'Given money that does not match the shares, tax or payer, when it is saved, then it is refused and the job stays arrived'
);

-- After the close

select results_eq(
  $$select pg_temp.short(a), (select array_agg(k order by k) from jsonb_object_keys(a -> 'money') k), a -> 'facts', a -> 'job',
           pg_temp.tells(a), (a -> 'money') - 'closed_at', (a -> 'money' ->> 'closed_at')::timestamptz = now()
      from pg_temp.page('cash-1') a$$,
  $$values ('done', array['amount_cents', 'balance_change_cents', 'closed_at', 'name', 'paid_to', 'payment_method', 'tax_basis_points',
                          'tax_cents', 'tech_parts_cents', 'tech_percent', 'tech_share_cents', 'time_zone'],
            'null'::jsonb, 'null'::jsonb, false,
            '{"amount_cents": 15000, "tax_basis_points": null, "tax_cents": 0, "payment_method": "cash", "paid_to": "tech",
              "tech_parts_cents": 1200, "tech_percent": 50, "tech_share_cents": 8100, "balance_change_cents": -6900,
              "name": "Rosa", "time_zone": "America/New_York"}'::jsonb, true)$$,
  'Given the job is closed, when the page opens, then it shows the money and no name, phone, address, note or field: the answer of the database has only the keys of "The money"'
);

select pg_temp.arrived(array['words']);
create temp table words_said as
  select pg_temp.owner_closes('words', pg_temp.money(15000, 1200) || jsonb_build_object('parts', jsonb_build_array(
           jsonb_build_object('name', 'Deadbolt for Grace Kim', 'quantity', 1, 'cost_cents', 1200, 'paid_by', 'tech')))) as closed;
create temp table words_fixed as select pg_temp.correct('words', 14000, 1200, 'Grace Kim paid less') as corrected;
select results_eq(
  $$select closed, corrected, pg_temp.told(a), pg_temp.told(b), concat(a, b) ~* 'Deadbolt|paid less|Gate',
           pg_temp.tells(a) or pg_temp.tells(b) from words_said, words_fixed, pg_temp.page('words-1') a, pg_temp.look('words-1') b$$,
  $$values ('closed', 'corrected', '14000 7600 -6400', '14000 7600 -6400', false, false)$$,
  'Given a part''s name, a correction''s reason or a note with the customer''s name in it, when the closed job is read, then no text a person typed is in the answer'
);

-- Sam and Tess have one job each, so a settle-up is of that job.
select pg_temp.arrived(array['fixed'], 'Sam');
create temp table fixed (n int, did text, page text);
create temp table fixed_did as select pg_temp.short(pg_temp.close('fixed-1', pg_temp.money(15000))) as did;
insert into fixed select 1, did, pg_temp.told(pg_temp.page('fixed-1')) from fixed_did;
update fixed_did set did = pg_temp.correct('fixed', 12000);
insert into fixed select 2, did, pg_temp.told(pg_temp.page('fixed-1')) from fixed_did;
update fixed_did set did = pg_temp.settle('fixed');
insert into fixed select 3, did, pg_temp.told(pg_temp.page('fixed-1')) from fixed_did;
update fixed_did set did = pg_temp.correct('fixed', 10000);
insert into fixed select 4, did, pg_temp.told(pg_temp.page('fixed-1')) from fixed_did;
select results_eq(
  $$select did, page from fixed order by n$$,
  $$values ('done', '15000 7500 -7500'), ('corrected', '12000 6000 -6000'), ('closed', '12000 6000 -6000'),
           ('corrected', '10000 5000 -5000')$$,
  'Given a closed job, when the owner settles up or corrects it, then it works as with any tech, and the page shows the corrected amounts'
);

select pg_temp.arrived(array['by-owner']), pg_temp.taken(array['by-owner-early']);
select pg_temp.owner_closes(j, pg_temp.money(15000, 0, 'business')) from unnest(array['by-owner', 'by-owner-early']) j;
select results_eq(
  $$select j, pg_temp.short(a), pg_temp.told(a), a -> 'money' ->> 'name'
      from unnest(array['by-owner', 'by-owner-early']) j, lateral pg_temp.page(j || '-1') a order by j$$,
  $$values ('by-owner', 'done', '15000 7500 7500', 'Rosa'), ('by-owner-early', 'done', '15000 7500 7500', 'Rosa')$$,
  'Given the owner closes the job in the app, when the link is read in the tech''s browser, then the money shows there too'
);

select pg_temp.arrived(array['month', 'month-fixed', 'nearly']);
select pg_temp.owner_closes(j, pg_temp.money(15000)) from unnest(array['month', 'month-fixed', 'nearly']) j;
select pg_temp.closed_ago('month', '720 hours'), pg_temp.closed_ago('month-fixed', '721 hours'),
       pg_temp.closed_ago('nearly', interval '720 hours' - interval '1 second');
create temp table month_fixed as select pg_temp.correct('month-fixed', 12000) as did;
create temp table month_said as
  select n, j, b, pg_temp.page(j || '-1', b) as answer
    from unnest(array['month', 'month-fixed', 'nearly']) with ordinality x(j, n), unnest(array['phone', 'laptop', null]) b;
select results_eq(
  $$select j, max(pg_temp.short(answer)) filter (where b = 'phone'), max(pg_temp.short(answer)) filter (where b = 'laptop'),
           max(pg_temp.short(answer)) filter (where b is null), max(pg_temp.told(answer)) filter (where b = 'phone'),
           bool_or(answer::text ~ 'Key Pro|Rosa') from month_said, month_fixed where did = 'corrected' group by n, j order by n$$,
  $$values ('month', 'ended', 'ended', 'ended', '', false), ('month-fixed', 'ended', 'ended', 'ended', '', false),
           ('nearly', 'done', 'other_browser', 'other_browser', '15000 7500 -7500', true)$$,
  'Given a job closed 30 days ago, when the link is read, then it has ended with no name, in any browser; one second before, the money shows; a correction does not start the 30 days again'
);

create temp table elsewhere (n int, answer jsonb);
insert into elsewhere values
  (1, pg_temp.page('cash-1', 'laptop')), (2, pg_temp.page('cash-1', null)),
  (3, pg_temp.look('cash-1', 'laptop')), (4, pg_temp.look('cash-1', null)),
  (5, pg_temp.close('cash-1', pg_temp.money(2000), 'laptop')), (6, pg_temp.close('cash-1', pg_temp.money(2000), null));
select results_eq(
  $$select n, pg_temp.short(answer), pg_temp.no_money(answer), answer::text ~ '15000|8100|6900|Rosa' or pg_temp.tells(answer)
      from elsewhere order by n$$,
  $$select n, 'other_browser', true, false from generate_series(1, 6) n$$,
  'Given the closed job, when another browser or no cookie reads the link, then no money is in the answer'
);

select pg_temp.arrived(array['removed'], 'Tess');
select pg_temp.close('removed-1', pg_temp.money(15000));
create temp table removed as select pg_temp.page('removed-1') -> 'money' ->> 'name' as name_before;
select pg_temp.settle('removed');
create temp table removed_said as
  select pg_temp.short_outcome(pg_temp.as_olive(format('select identity.remove_outside_tech(%L, %L)', pg_temp.id('a'),
           (select tech_id from jobs.jobs where id = pg_temp.id('removed'))))) as did;
select results_eq(
  $$select name_before, did, pg_temp.short(a), pg_temp.told(a), a -> 'money' -> 'name', a::text ~ 'Tess'
      from removed, removed_said, pg_temp.page('removed-1') a$$,
  $$values ('Tess', 'removed', 'done', '15000 7500 -7500', 'null'::jsonb, false)$$,
  'Given a removed person, when their browser reads the closed job, then the money shows with no name'
);

-- Only this browser

select pg_temp.arrived(array['mine', 'digits-new', 'back', 'canceled', 'replaced']);
select pg_temp.jobs(array['digits']), pg_temp.send('digits', 'digits-1');
select pg_temp.renew('digits-new', 'digits-new-1', 'digits-new-2'), pg_temp.take_back('back'), pg_temp.cancel('canceled'),
       pg_temp.renew('replaced', 'replaced-1', 'replaced-2');
create temp table others as
  select x.*, pg_temp.rows_of(job) as before
    from (values (1, 'mine', 'mine-1', 'laptop', 'other_browser'), (2, 'mine', 'mine-1', null, 'other_browser'),
                 (3, 'mine', 'unknown', 'phone', 'not_found'), (4, 'digits', 'digits-1', 'phone', 'waiting'),
                 (5, 'digits-new', 'digits-new-2', 'laptop', 'new_browser'), (6, 'back', 'back-1', 'phone', 'taken_back'),
                 (7, 'canceled', 'canceled-1', 'phone', 'canceled'), (8, 'replaced', 'replaced-1', 'phone', 'replaced'))
         x(n, job, token, browser, want);
create temp table others_said as
  select n, pg_temp.look(token, browser) as looked, pg_temp.close(token, pg_temp.money(15000), browser) as closed from others;
select results_eq(
  $$select want, pg_temp.short(looked), pg_temp.short(closed), looked -> 'close', pg_temp.no_money(looked) and pg_temp.no_money(closed),
           concat(looked, closed) ~ 'Grace|1656101|Cedar|4417|Schlage|18500', before = pg_temp.rows_of(job)
      from others join others_said using (n) order by n$$,
  $$select want, want, want, 'null'::jsonb, true, false, true from others order by n$$,
  'Given another browser, no cookie, an unknown token, a link that waits for digits or one that is over, when the close is asked for or sent, then its state answers and nothing changes'
);

create temp table doors (part int, n int, name text, statement text);
insert into doors values
  (1, 1, 'close_view_job_link', 'select dispatch.close_view_job_link(sha256(''x''), sha256(''y''))'),
  (1, 2, 'close_job_link', format('select dispatch.close_job_link(sha256(''x''), sha256(''y''), %L::jsonb)', pg_temp.money(15000))),
  (2, 1, 'closed_money_as', format('select jobs.closed_money_as(%1$L, %1$L, %1$L)', pg_temp.id('a'))),
  (2, 2, 'held_job_as', format('select jobs.held_job_as(%1$L, %1$L, %1$L)', pg_temp.id('a')));
select results_eq(
  $$select name, pg_temp.call(pg_temp.id('olive'), statement) ->> 'error', pg_temp.short(pg_temp.call(null, statement))
      from doors where part = 1 order by n$$,
  $$values ('close_view_job_link', '42501', 'not_found'), ('close_job_link', '42501', 'not_found')$$,
  'Given a signed-in caller, when they reach a new page function, then 42501; with no caller it answers'
);
select results_eq(
  $$select as_role, name, pg_temp.call(null, statement, as_role) ->> 'error'
      from doors, unnest(array['authenticated', 'jovi_api']) as_role where part = 2 or as_role = 'authenticated' order by as_role, part, n$$,
  $$values ('authenticated', 'close_view_job_link', '42501'), ('authenticated', 'close_job_link', '42501'),
           ('authenticated', 'closed_money_as', '42501'), ('authenticated', 'held_job_as', '42501'),
           ('jovi_api', 'closed_money_as', '42501'), ('jovi_api', 'held_job_as', '42501')$$,
  'Given `authenticated`, or `jovi_api` on a core, when they call it, then 42501'
);

-- No money is refused before the link is looked for: here nobody has the token.
select results_eq(
  $$select name, pg_temp.call(null, replace(statement, 'sha256(''x'')', '''short''::bytea')) ->> 'error',
           pg_temp.call(null, replace(statement, 'sha256(''x'')', 'null::bytea')) ->> 'error',
           pg_temp.call(null, replace(statement, 'sha256(''y'')', '''short''::bytea')) ->> 'error' from doors where part = 1
    union all
    select 'no money', pg_temp.call(null, 'select dispatch.close_job_link(sha256(''x''), sha256(''y''), null::jsonb)') ->> 'error', null, null
    order by 1$$,
  $$values ('close_job_link', '22023', '22023', '22023'), ('close_view_job_link', '22023', '22023', '22023'), ('no money', '22023', null, null)$$,
  'Given a hash that is not 32 bytes, or no money, when the close is sent, then 22023'
);

-- "bare" is done with no split.
select pg_temp.arrived(array['bare']);
update jobs.jobs set status = 'done', closed_at = now(), closed_by = tech_id where id = pg_temp.id('bare');
create temp table asked as
  select n, who, pg_temp.core(format('select jobs.closed_money_as(%L, %L, %L)', pg_temp.id('a'), pg_temp.id(job), person)) as answer
    from (select 1, 'who did it', 'cash', (select tech_id from jobs.jobs where id = pg_temp.id('cash'))
          union all select 2, 'the owner', 'cash', pg_temp.id('olive')
          union all select 3, 'another tech', 'cash', (select tech_id from jobs.jobs where id = pg_temp.id('fixed'))
          union all select 4, 'no split', 'bare', (select tech_id from jobs.jobs where id = pg_temp.id('bare'))
          union all select 5, 'still open', 'looked', (select tech_id from jobs.jobs where id = pg_temp.id('looked'))) x(n, who, job, person);
select results_eq(
  $$select who, answer -> 'amount_cents', answer = 'null'::jsonb from asked order by n$$,
  $$values ('who did it', '15000'::jsonb, false), ('the owner', null, true), ('another tech', null, true),
           ('no split', null, true), ('still open', null, true)$$,
  'Given a closed job, when its money is read for a person, then only who did it gets it; a job with no split, or an open one, has none'
);
select results_eq(
  $$select pg_temp.short(a), pg_temp.no_money(a) from pg_temp.page('bare-1') a$$,
  $$values ('done', true)$$,
  'Given a closed job with no split, when the page opens, then it is closed and there is no money to show'
);

select * from finish();
rollback;
