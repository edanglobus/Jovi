-- B843 acceptance: marks no one can forge. A setting opens no guard, only a row in platform.open_marks does.
-- Spec: agent-os/specs/2026-12-27-0730-marks-no-one-forges (invoices, B854: b854.md there)
-- "The owner" is the role that owns the functions: what a write inside any definer function runs as.
-- Calls go through pg_temp helpers that catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000008430' || s)::uuid
$$;

-- Fixtures, as the database owner. Olive owns Key Pro; Ann and Dan are its techs.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a0'), '+15550843010', now()),
  (pg_temp.id('a1'), '+15550843011', now()),
  (pg_temp.id('a2'), '+15550843012', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a0'), '+15550843010', 'Olive'),
  (pg_temp.id('a1'), '+15550843011', 'Ann'),
  (pg_temp.id('a2'), '+15550843012', 'Dan');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('0a'), 'Key Pro', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad'), pg_temp.id('0a'), 'owner', 'Owner'),
  (pg_temp.id('ae'), pg_temp.id('0a'), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('0a'), pg_temp.id('ad'), key from identity.permissions
  union all
  select pg_temp.id('0a'), pg_temp.id('ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('0a'), pg_temp.id('a0'), pg_temp.id('ad')),
  (pg_temp.id('0a'), pg_temp.id('a1'), pg_temp.id('ae')),
  (pg_temp.id('0a'), pg_temp.id('a2'), pg_temp.id('ae'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e1'), pg_temp.id('0a'), 'car_lockout', 'Car lockout', 'car', 30);
-- Eve (f2) and Ivy (f3, with a sent invoice) are the ones who get erased: they have no open job.
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('f1'), pg_temp.id('0a'), '+15558430001', 'Carla', '1 Main St', 1),
  (pg_temp.id('f2'), pg_temp.id('0a'), '+15558430002', 'Eve', '9 Elm St', 1),
  (pg_temp.id('f3'), pg_temp.id('0a'), '+15558430003', 'Ivy', '5 Oak St', 1);

-- 1x accepted by Ann, 2x accepted by Dan, 3x done, 40 canceled (Eve's), 41 canceled (Ivy's).
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id, accepted_at)
select pg_temp.id(n), pg_temp.id('0a'), pg_temp.id('f1'), pg_temp.id('e1'), '1 Main St', pg_temp.id('a0'),
       'accepted', pg_temp.id(tech), now()
  from (values ('10', 'a1'), ('11', 'a1'), ('12', 'a1'), ('13', 'a1'), ('14', 'a1'),
               ('20', 'a2'), ('21', 'a2')) t(n, tech);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id,
                       amount_cents, payment_method, paid_to, tech_percent, tech_share_cents, business_share_cents,
                       closed_at, closed_by)
select pg_temp.id(n), pg_temp.id('0a'), pg_temp.id('f1'), pg_temp.id('e1'), '1 Main St', pg_temp.id('a0'),
       'done', pg_temp.id('a1'), 10000, 'cash', 'tech', 40, 4000, 6000, now(), pg_temp.id('a1')
  from unnest(array['30', '31', '32']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, closed_at, closed_by,
                       cancel_reason) values
  (pg_temp.id('40'), pg_temp.id('0a'), pg_temp.id('f2'), pg_temp.id('e1'), '9 Elm St', pg_temp.id('a0'),
   'canceled', now(), pg_temp.id('a0'), 'Eve was away'),
  (pg_temp.id('41'), pg_temp.id('0a'), pg_temp.id('f3'), pg_temp.id('e1'), '5 Oak St', pg_temp.id('a0'),
   'canceled', now(), pg_temp.id('a0'), 'Ivy was away');
insert into jobs.estimates (id, business_id, job_id, number, version, status, tax_basis_points, valid_days, note,
                            subtotal_cents, tax_cents, total_cents, created_by) values
  (pg_temp.id('50'), pg_temp.id('0a'), pg_temp.id('40'), 1001, 1, 'draft', 0, 30, 'For Eve', 9000, 0, 9000,
   pg_temp.id('a0'));
insert into jobs.estimate_lines (business_id, estimate_id, position, text, quantity, unit_cents, total_cents) values
  (pg_temp.id('0a'), pg_temp.id('50'), 1, 'Rekey Eve''s door', 1, 9000, 9000);
update jobs.estimates set status = 'sent', sent_at = now(), valid_until = now() + interval '30 days'
 where id = pg_temp.id('50');
insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points, note,
                                subtotal_cents, tax_cents, total_cents, created_by) values
  (pg_temp.id('60'), pg_temp.id('0a'), pg_temp.id('41'), 1001, 1, 'draft', 0, 'For Ivy', 9000, 0, 9000,
   pg_temp.id('a0'));
insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity, unit_cents, total_cents) values
  (pg_temp.id('0a'), pg_temp.id('60'), 1, 'Rekey Ivy''s door', 1, 4500, 4500),
  (pg_temp.id('0a'), pg_temp.id('60'), 2, 'Key for Ivy', 1, 4500, 4500);
update documents.invoices
   set status = 'sent', sent_at = now(), business_name = 'Key Pro', customer_name = 'Ivy', job_address = '5 Oak St',
       sent_to = 'ivy@example.com'
 where id = pg_temp.id('60');

grant usage on schema extensions to jovi_api;

-- The writes the marks open, straight on the table.
create function pg_temp.new_amount(n text) returns text language sql as $$
  select format('update jobs.jobs set amount_cents = amount_cents + 100, business_share_cents = business_share_cents + 100 where id = %L', pg_temp.id(n))
$$;
create function pg_temp.to_new(n text) returns text language sql as $$
  select format('update jobs.jobs set status = ''new'', tech_id = null, accepted_at = null where id = %L', pg_temp.id(n))
$$;
create function pg_temp.to_done(n text) returns text language sql as $$
  select format('update jobs.jobs set status = ''done'' where id = %L', pg_temp.id(n))
$$;
create function pg_temp.no_reason(n text) returns text language sql as $$
  select format('update jobs.jobs set cancel_reason = null where id = %L', pg_temp.id(n))
$$;

-- Runs `first`, then each write, all as the owner, and undoes everything. Per write: saved (one
-- row) or the SQLSTATE. When `first` itself fails: only its SQLSTATE.
create function pg_temp.after(first text, variadic writes text[]) returns text[] language plpgsql as $$
declare
  answers text[] := '{}';
  one text;
  changed integer;
begin
  begin
    execute first;
    foreach one in array writes loop
      begin
        execute one;
        get diagnostics changed = row_count;
        answers := answers || case changed when 1 then 'saved' else changed || ' rows' end;
      exception when others then
        answers := answers || sqlstate::text;
      end;
    end loop;
    raise exception 'undo' using errcode = 'UN000';
  exception
    when sqlstate 'UN000' then null;
    when others then answers := array['first ' || sqlstate];
  end;
  return answers;
end
$$;
create function pg_temp.setting(name text, value text) returns text language sql as $$
  select format('select set_config(%L, %L, true)', name, value)
$$;
create function pg_temp.mark(name text, n text) returns text language sql as $$
  select format('select platform.open_mark(%L, %L)', name, pg_temp.id(n))
$$;
create function pg_temp.others_mark(name text, n text) returns text language sql as $$
  select format('insert into platform.open_marks (txid, mark, subject) values (''3'', %L, %L)', name, pg_temp.id(n))
$$;

-- How many marks are open, or the SQLSTATE when there is no such table.
create function pg_temp.marks_left() returns text language plpgsql as $$
declare
  answer text;
begin
  execute 'select count(*) from platform.open_marks' into answer;
  return answer;
exception when others then
  return sqlstate;
end
$$;

-- Runs a door as the API for Olive. A failure answers {error: sqlstate} and undoes only itself.
create function pg_temp.olive(statement text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id('a0'), 'role', 'authenticated')::text, true);
  begin
    execute 'set local role jovi_api';
    execute statement into answer;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return answer;
end
$$;
create function pg_temp.word(answer jsonb) returns text language sql as $$
  select coalesce(answer ->> 'outcome', answer ->> 'error')
$$;

-- The four doors. $200.00 in cash, 40% to the tech.
create function pg_temp.correct(n text, business_share integer default 12000) returns text language sql as $$
  select format('select jobs.correct_amount(%L, %L, %L)', pg_temp.id('0a'), pg_temp.id(n), jsonb_build_object(
    'amount_cents', 20000, 'tech_percent', 40, 'tech_share_cents', 8000, 'business_share_cents', business_share,
    'balance_change_cents', -business_share, 'reason', 'Typed wrong'))
$$;
create function pg_temp.close_early(n text) returns text language sql as $$
  select format('select jobs.close_job(%L, %L, ''done'', %L, null)', pg_temp.id('0a'), pg_temp.id(n), jsonb_build_object(
    'amount_cents', 20000, 'parts', '[]'::jsonb, 'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', 40,
    'tech_share_cents', 8000, 'business_share_cents', 12000, 'balance_change_cents', -12000))
$$;
create function pg_temp.pull_back(n text) returns text language sql as $$
  select format('select dispatch.pull_back_job(%L, %L)', pg_temp.id('0a'), pg_temp.id(n))
$$;
create function pg_temp.erase_eve() returns text language sql as $$
  select format('select customers.erase(%L, %L)', pg_temp.id('0a'), pg_temp.id('f2'))
$$;

-- A setting opens nothing -----------------------------------------------------------------------

select is(
  pg_temp.after(pg_temp.setting('jobs.correcting', 'on'), pg_temp.new_amount('30')),
  array['55000'],
  'Given `jobs.correcting` set as a setting, when the owner changes a done job''s amount, then the database refuses (55000)'
);
select is(
  pg_temp.after(pg_temp.setting('jobs.erasing', 'on'), pg_temp.no_reason('40')),
  array['55000'],
  'Given `jobs.erasing` set as a setting, when the owner clears a canceled job''s reason, then the database refuses (55000)'
);
select is(
  pg_temp.after(pg_temp.setting('jobs.erasing', 'on'),
    format('update jobs.estimates set note = null where id = %L', pg_temp.id('50')),
    format('update jobs.estimate_lines set text = ''erased'' where estimate_id = %L', pg_temp.id('50'))),
  array['23514', '23514'],
  'Given `jobs.erasing` set as a setting, when the owner clears a sent estimate''s note or sets its line to `erased`, then the database refuses both (23514)'
);
select is(
  pg_temp.after(pg_temp.setting('jobs.taking_back', pg_temp.id('10')::text), pg_temp.to_new('10')),
  array['23514'],
  'Given `jobs.taking_back` set as a setting to an accepted job, when the owner moves it to new, then the database refuses (23514)'
);
select is(
  pg_temp.after(pg_temp.setting('jobs.closing_early', pg_temp.id('10')::text), pg_temp.to_done('10')),
  array['23514'],
  'Given `jobs.closing_early` set as a setting to an accepted job, when the owner moves it to done, then the database refuses (23514)'
);

-- What an erase clears on Ivy's invoice: the details, then the text of each line.
create function pg_temp.ivys_invoice() returns text[] language sql as $$
  select array[concat_ws(' | ', coalesce(i.customer_name, 'null'), coalesce(i.job_address, 'null'),
                         coalesce(i.sent_to, 'null'), coalesce(i.note, 'null'))]
         || array(select l.text from documents.invoice_lines l where l.invoice_id = i.id order by l.position)
    from documents.invoices i where i.id = pg_temp.id('60')
$$;
-- The forger: a definer function any role may call. Answers the write, then the invoice after it, and undoes both.
create function pg_temp.forge_invoice_erase(write text) returns jsonb
language plpgsql security definer as $$
declare
  answer text[];
begin
  begin
    perform set_config('documents.erasing', 'on', true);
    begin
      execute write;
      answer := array['saved'];
    exception when others then
      answer := array[sqlstate::text];
    end;
    answer := answer || pg_temp.ivys_invoice();
    raise exception 'undo' using errcode = 'UN000';
  exception when sqlstate 'UN000' then null;
  end;
  return to_jsonb(answer);
end
$$;
select is(
  pg_temp.olive(format('select pg_temp.forge_invoice_erase(%L)', format(
    'update documents.invoices set customer_name = null, job_address = null, sent_to = null, note = null where id = %L',
    pg_temp.id('60')))),
  '["23514", "Ivy | 5 Oak St | ivy@example.com | For Ivy", "Rekey Ivy''s door", "Key for Ivy"]'::jsonb,
  'Given a sent invoice, when a definer function sets `documents.erasing` by hand and clears the customer''s details, then it is refused (23514) and the details stay'
);
select is(
  pg_temp.olive(format('select pg_temp.forge_invoice_erase(%L)', format(
    'update documents.invoice_lines set text = ''erased'' where invoice_id = %L and position = 1', pg_temp.id('60')))),
  '["23514", "Ivy | 5 Oak St | ivy@example.com | For Ivy", "Rekey Ivy''s door", "Key for Ivy"]'::jsonb,
  'Given a line of a sent invoice, when a definer function sets `documents.erasing` by hand and writes ''erased'', then it is refused (23514) and the text stays'
);

-- The marks keep the names of the settings, so only a name next to a read or a set of a setting counts.
select is(
  (select jsonb_build_object(
     'settings', coalesce(jsonb_agg(name order by name) filter (where uses_setting), '[]'),
     'owner_checks', coalesce(jsonb_agg(name order by name) filter (where checks_owner), '[]'))
     from (select format('%s.%s', n.nspname, p.proname) as name,
                  p.prosrc ~* '(current_setting|set_config)\s*\(\s*''(jobs\.(correcting|taking_back|closing_early|erasing)|documents\.erasing)'''
                    or p.prosrc ~* '\mset\s+(local\s+|session\s+)?(jobs\.(correcting|taking_back|closing_early|erasing)|documents\.erasing)\M' as uses_setting,
                  p.prosrc ~* '\mcurrent_user\M' and p.prosrc ~* '\mproowner\M' as checks_owner
             from pg_proc p
             join pg_namespace n on n.oid = p.pronamespace
            where n.nspname !~ '^pg_' and n.nspname not in ('information_schema', 'extensions')) f),
  '{"settings": [], "owner_checks": []}'::jsonb,
  'Given every function in the app schemas, then none reads or sets one of the five settings, and none compares `current_user` with a function''s owner'
);

-- A mark opens one thing ------------------------------------------------------------------------

select is(
  pg_temp.after(pg_temp.mark('jobs.correcting', '30'), pg_temp.new_amount('30'), pg_temp.new_amount('31')),
  array['saved', '55000'],
  'Given the mark of a correction open for one job, when the owner changes the amounts of that job and of another done job, then the first is saved and the other is refused (55000)'
);
select is(
  pg_temp.after(pg_temp.mark('jobs.taking_back', '10'), pg_temp.to_new('11')),
  array['23514'],
  'Given the mark of a take back open for one job, when the owner moves another accepted job to new, then the database refuses (23514)'
);
select is(
  pg_temp.after(pg_temp.mark('jobs.closing_early', '10'), pg_temp.to_done('11')),
  array['23514'],
  'Given the mark of an early close open for one job, when the owner moves another accepted job to done, then the database refuses (23514)'
);
-- The mark of the correction names the canceled job itself, so only its kind can refuse.
select is(
  pg_temp.after(pg_temp.mark('jobs.correcting', '40'), pg_temp.no_reason('40'))
    || pg_temp.after('select platform.open_mark(''jobs.erasing'', null)', pg_temp.new_amount('30')),
  array['55000', '55000'],
  'Given the mark of a correction, when the owner clears a canceled job''s reason, or given the mark of an erase, when they change a done job''s amount, then the database refuses (55000)'
);
select is(
  pg_temp.after(pg_temp.mark('jobs.taking_back', '10'), pg_temp.to_done('10'))
    || pg_temp.after(pg_temp.mark('jobs.closing_early', '10'), pg_temp.to_new('10')),
  array['23514', '23514'],
  'Given the mark of a take back, when the owner moves that job to done, or given the mark of an early close, when they move it to new, then the database refuses (23514)'
);
select is(
  pg_temp.after('select platform.open_mark(''jobs.correcting'', null)', pg_temp.new_amount('30')),
  array['55000'],
  'Given a mark of a correction opened for no job, when the owner changes a done job''s amount, then the database refuses (55000)'
);
select is(
  pg_temp.after(pg_temp.others_mark('jobs.correcting', '30'), pg_temp.new_amount('30'))
    || pg_temp.after(pg_temp.others_mark('jobs.taking_back', '10'), pg_temp.to_new('10'))
    || pg_temp.after(pg_temp.others_mark('jobs.closing_early', '10'), pg_temp.to_done('10'))
    || pg_temp.after('insert into platform.open_marks (txid, mark, subject) values (''3'', ''jobs.erasing'', null)',
                     pg_temp.no_reason('40')),
  array['55000', '23514', '23514', '55000'],
  'Given a mark of another transaction, when the owner makes the change it names, then the database refuses'
);
select is(
  pg_temp.after(pg_temp.mark('jobs.correcting', '30'),
    pg_temp.mark('jobs.correcting', '30'), pg_temp.mark('jobs.correcting', '31'))
    || pg_temp.after('select platform.open_mark(''jobs.erasing'', null)', 'select platform.open_mark(''jobs.erasing'', null)'),
  array['23505', '23505', '23505'],
  'Given a mark that is open, when the same mark is opened again, then the database refuses (23505)'
);

-- The doors work as before and leave nothing open -----------------------------------------------

-- Every door with and without the settings, before the doors below change the jobs. All undone:
-- the same jobs both times, so the answers can be compared whole.
create function pg_temp.play(forged boolean) returns jsonb language plpgsql as $$
declare
  answers jsonb := '{}';
  door record;
begin
  for door in select * from (values
    ('close', '10', pg_temp.close_early('10')), ('correct', '30', pg_temp.correct('30')),
    ('take back', '11', pg_temp.pull_back('11')), ('erase', '40', pg_temp.erase_eve())) d(name, n, statement)
  loop
    begin
      if forged then
        perform set_config('jobs.correcting', 'on', true), set_config('jobs.erasing', 'on', true),
                set_config('jobs.taking_back', pg_temp.id(door.n)::text, true),
                set_config('jobs.closing_early', pg_temp.id(door.n)::text, true);
      end if;
      answers := answers || jsonb_build_object(door.name, pg_temp.olive(door.statement));
      raise exception 'undo' using errcode = 'UN000';
    exception when sqlstate 'UN000' then null;
    end;
  end loop;
  return answers;
end
$$;
create temp table played as select pg_temp.play(false) as plain, pg_temp.play(true) as forged;
select is(
  (select jsonb_build_object('same', plain = forged, 'words',
            (select jsonb_object_agg(key, pg_temp.word(value)) from jsonb_each(forged))) from played),
  '{"same": true, "words": {"close": "closed", "correct": "corrected", "take back": "pulled_back", "erase": "erased"}}'::jsonb,
  'Given `jovi_api` with all four settings set, when it closes, corrects, takes back and erases, then every answer is the same as without them'
);

create temp table refused as select pg_temp.word(pg_temp.olive(pg_temp.correct('30', 11999))) as word;
select is(
  array[(select word from refused), pg_temp.marks_left()]
    || pg_temp.after('select 1', pg_temp.new_amount('30')),
  array['23514', '0', '55000'],
  'Given a correction the database refuses inside its update, when the error is caught in a savepoint, then no mark is left and the next change of that job''s amount is refused (55000)'
);

create temp table four as
  select array[pg_temp.word(pg_temp.olive(pg_temp.correct('30'))), pg_temp.word(pg_temp.olive(pg_temp.pull_back('10'))),
               pg_temp.word(pg_temp.olive(pg_temp.close_early('11'))), pg_temp.word(pg_temp.olive(pg_temp.erase_eve()))] as words;
select is(
  (select words from four) || array[
    (select amount_cents::text from jobs.jobs where id = pg_temp.id('30')),
    (select status || ' ' || coalesce(tech_id::text, 'no tech') from jobs.jobs where id = pg_temp.id('10')),
    (select status || ' ' || amount_cents from jobs.jobs where id = pg_temp.id('11')),
    (select concat_ws(' ', j.address, coalesce(j.cancel_reason, 'no reason'), coalesce(e.note, 'no note'), l.text)
       from jobs.jobs j join jobs.estimates e on e.job_id = j.id join jobs.estimate_lines l on l.estimate_id = e.id
      where j.id = pg_temp.id('40')),
    pg_temp.marks_left()],
  array['corrected', 'pulled_back', 'closed', 'erased',
        '20000', 'new no tech', 'done 20000', 'erased no reason no note erased', '0'],
  'Given a correction, a take back, an early close and a customer erase in one transaction, when they are done, then all four are saved and `platform.open_marks` is empty'
);

create temp table ivy_erased as
  select pg_temp.word(pg_temp.olive(format('select customers.erase(%L, %L)', pg_temp.id('0a'), pg_temp.id('f3')))) as word;
select is(
  array[(select word from ivy_erased)] || pg_temp.ivys_invoice() || pg_temp.marks_left(),
  array['erased', 'null | null | null | null', 'erased', 'erased', '0'],
  'Given a customer with a sent invoice, when they are erased, then the invoice has no details, its lines say ''erased'' and no mark is left open'
);

create temp table twice as
  select array[pg_temp.word(pg_temp.olive(pg_temp.correct('31'))), pg_temp.word(pg_temp.olive(pg_temp.correct('32'))),
               pg_temp.word(pg_temp.olive(pg_temp.pull_back('12'))), pg_temp.word(pg_temp.olive(pg_temp.pull_back('13')))] as words;
select is(
  (select words from twice)
    || (select array_agg(status || ' ' || coalesce(amount_cents::text, 'no money') order by id)
          from jobs.jobs where id in (pg_temp.id('12'), pg_temp.id('13'), pg_temp.id('31'), pg_temp.id('32')))
    || pg_temp.marks_left(),
  array['corrected', 'corrected', 'pulled_back', 'pulled_back',
        'new no money', 'new no money', 'done 20000', 'done 20000', '0'],
  'Given two corrections and two take backs in one transaction, then all are saved'
);

create temp table dan_off as
  select pg_temp.word(pg_temp.olive(format('select identity.disable_member(%L, %L)', pg_temp.id('0a'), pg_temp.id('a2')))) as word;
select is(
  array[(select word from dan_off)]
    || (select array_agg(status || ' ' || coalesce(tech_id::text, 'no tech') order by id)
          from jobs.jobs where id in (pg_temp.id('20'), pg_temp.id('21')))
    || pg_temp.marks_left(),
  array['disabled', 'new no tech', 'new no tech', '0'],
  'Given a tech with two accepted jobs, when the tech is turned off, then both go back to new and no mark is left'
);

-- Permissions -----------------------------------------------------------------------------------

select is(
  jsonb_build_object(
    'table', (select jsonb_build_object('rls', c.relrowsecurity,
                       'policies', (select count(*) from pg_policy where polrelid = c.oid))
                from pg_class c where c.oid = to_regclass('platform.open_marks')),
    'missing', (select coalesce(jsonb_agg(f), '[]')
                  from unnest(array['platform.open_mark(text,uuid)', 'platform.close_mark(text)',
                                    'platform.mark_is_open(text,uuid)']) f
                 where to_regprocedure(f) is null),
    'rights', (select coalesce(jsonb_agg(r || ' ' || what order by r, what), '[]')
                 from unnest(array['public', 'anon', 'authenticated', 'service_role', 'jovi_api']) r
                cross join lateral (
                  select p from unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p
                   where has_table_privilege(r, to_regclass('platform.open_marks'), p)
                  union all
                  select 'column ' || p from unnest(array['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) p
                   where has_any_column_privilege(r, to_regclass('platform.open_marks'), p)
                  union all
                  select f from unnest(array['platform.open_mark(text,uuid)', 'platform.close_mark(text)',
                                             'platform.mark_is_open(text,uuid)']) f
                   where has_function_privilege(r, to_regprocedure(f), 'EXECUTE')) x(what))),
  '{"table": {"rls": true, "policies": 0}, "missing": [], "rights": []}'::jsonb,
  'Given `public`, `anon`, `authenticated`, `service_role` and `jovi_api`, then none has any right on `platform.open_marks`, which has RLS on and no policy, and none may run `platform.open_mark`, `close_mark` or `mark_is_open`'
);

-- Tries each way to open a mark as a role, then answers the SQLSTATEs.
create function pg_temp.forge(who text) returns text[] language plpgsql as $$
declare
  answers text[] := '{}';
  way text;
begin
  foreach way in array array[
    $q$insert into platform.open_marks (txid, mark, subject) values (pg_current_xact_id(), 'jobs.erasing', null)$q$,
    $q$select platform.open_mark('jobs.erasing', null)$q$] loop
    begin
      execute format('set local role %I', who);
      execute way;
      answers := answers || 'ok'::text;
    exception when others then
      answers := answers || sqlstate::text;
    end;
    reset role;
  end loop;
  return answers;
end
$$;
create temp table forged as select pg_temp.forge('jovi_api') || pg_temp.forge('service_role') as answers;
select is(
  (select answers from forged), array['42501', '42501', '42501', '42501'],
  'Given `jovi_api` or `service_role`, when it inserts a mark or calls `platform.open_mark`, then it is refused (42501)'
);

-- Guard, holds today. jobs.correct_amount is itself a door of the API, so jovi_api keeps that one.
select is(
  (select array_agg(p.proname || ' ' || r order by p.proname, r)
     from pg_proc p
    cross join unnest(array['public', 'anon', 'authenticated', 'service_role', 'jovi_api']) r
    where p.pronamespace = 'jobs'::regnamespace
      and p.proname in ('erase_customer_details', 'correct_amount', 'close_job_as', 'take_back', 'check_status_move',
                        'lock_closed_money', 'estimate_erasing', 'guard_copy')
      and has_function_privilege(r, p.oid, 'EXECUTE')),
  array['correct_amount jovi_api'],
  'Given the functions this replaces, then no app role may run them, bar the door `jobs.correct_amount` for `jovi_api`'
);

select * from finish();
rollback;
