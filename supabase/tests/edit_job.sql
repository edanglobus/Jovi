-- B85 acceptance: edit a job before and after accept. Spec: agent-os/specs/2026-12-15-1030-edit-job
-- The API calls jobs.edit_job(business, job, changes jsonb) as the role jovi_api, with the caller's
-- token claims set. `changes` holds only the keys sent, named like the columns: address,
-- job_type_id, custom_fields, scheduled_at, urgent, quoted_price_cents, lead_source, notes.
-- Answers {outcome}: edited {job, tech_notified} | illegal | not_found | unknown_job_type |
-- scheduled_in_past.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann, Dan and Tia are its techs;
-- Cal holds a custom role with job.create only. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000085a0', '+15550008510', now()),
  ('00000000-0000-0000-0000-0000000085a1', '+15550008511', now()),
  ('00000000-0000-0000-0000-0000000085a3', '+15550008513', now()),
  ('00000000-0000-0000-0000-0000000085a5', '+15550008515', now()),
  ('00000000-0000-0000-0000-0000000085a6', '+15550008516', now()),
  ('00000000-0000-0000-0000-0000000085b0', '+15550008520', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000085a0', '+15550008510', 'Olive'),
  ('00000000-0000-0000-0000-0000000085a1', '+15550008511', 'Ann'),
  ('00000000-0000-0000-0000-0000000085a3', '+15550008513', 'Dan'),
  ('00000000-0000-0000-0000-0000000085a5', '+15550008515', 'Cal'),
  ('00000000-0000-0000-0000-0000000085a6', '+15550008516', 'Tia'),
  ('00000000-0000-0000-0000-0000000085b0', '+15550008520', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000850a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000850b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000085ad', '00000000-0000-0000-0000-00000000850a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000085ae', '00000000-0000-0000-0000-00000000850a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000085af', '00000000-0000-0000-0000-00000000850a', 'job_maker', 'Job maker'),
  ('00000000-0000-0000-0000-0000000085bd', '00000000-0000-0000-0000-00000000850b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000850a'::uuid, '00000000-0000-0000-0000-0000000085ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000850b', '00000000-0000-0000-0000-0000000085bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000850a', '00000000-0000-0000-0000-0000000085ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000000850a', '00000000-0000-0000-0000-0000000085af', 'job.create';
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000850a', '00000000-0000-0000-0000-0000000085a0', '00000000-0000-0000-0000-0000000085ad', true),
  ('00000000-0000-0000-0000-00000000850a', '00000000-0000-0000-0000-0000000085a1', '00000000-0000-0000-0000-0000000085ae', true),
  ('00000000-0000-0000-0000-00000000850a', '00000000-0000-0000-0000-0000000085a3', '00000000-0000-0000-0000-0000000085ae', true),
  ('00000000-0000-0000-0000-00000000850a', '00000000-0000-0000-0000-0000000085a5', '00000000-0000-0000-0000-0000000085af', true),
  ('00000000-0000-0000-0000-00000000850a', '00000000-0000-0000-0000-0000000085a6', '00000000-0000-0000-0000-0000000085ae', true),
  ('00000000-0000-0000-0000-00000000850b', '00000000-0000-0000-0000-0000000085b0', '00000000-0000-0000-0000-0000000085bd', true);
-- e1 and e2 are Key Pro types, e3 is a deleted Key Pro type, e9 is Bob's.
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, fields, deleted_at) values
  ('00000000-0000-0000-0000-0000000085e1', '00000000-0000-0000-0000-00000000850a', 'car_lockout', 'Car lockout', 'car', 30,
   '[{"key": "car_make", "label": "Car make", "type": "text", "required": true}]', null),
  ('00000000-0000-0000-0000-0000000085e2', '00000000-0000-0000-0000-00000000850a', 'rekey', 'Rekey', 'key', 60,
   '[{"key": "doors", "label": "Doors", "type": "number", "required": false}]', null),
  ('00000000-0000-0000-0000-0000000085e3', '00000000-0000-0000-0000-00000000850a', 'old_safe', 'Old safe', 'safe', 60, '[]', now()),
  ('00000000-0000-0000-0000-0000000085e9', '00000000-0000-0000-0000-00000000850b', 'rekey', 'Rekey', 'key', 60, '[]', null);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000085f1', '00000000-0000-0000-0000-00000000850a', '+15551118522', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000085f9', '00000000-0000-0000-0000-00000000850b', '+15553338544', null, null, 1);

-- Key Pro jobs, written straight in their state with an old updated_at, so a real write shows.
-- c1 new | c2 offered (Ann, Dan open) | c3 accepted (Ann) | c4 on the way (Ann) | c5 arrived (Ann)
-- c6 accepted (Dan, job_changed off) | c7 accepted (Tia, quiet hours) | c8 urgent, accepted (Tia)
-- ca accepted by Olive ("I'll take it") | cb accepted (Ann), for the edit that changes nothing
-- cc done | cd canceled | ce deleted | cf new, for the job type | d1 new, scheduled 2 days ago
-- d2 new with price, lead source and notes. b9 is Bob's job.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, notes,
                       custom_fields, urgent, quoted_price_cents, lead_source, scheduled_at,
                       created_by, updated_at, deleted_at)
  select ('00000000-0000-0000-0000-0000000085' || j.n)::uuid, '00000000-0000-0000-0000-00000000850a',
         '00000000-0000-0000-0000-0000000085f1', '00000000-0000-0000-0000-0000000085e1',
         j.status, j.tech::uuid, '1 Main St, Austin', 'Gate 42', '{"car_make": "Honda"}', j.urgent,
         j.price, j.lead, j.scheduled, '00000000-0000-0000-0000-0000000085a0',
         '2026-01-01T00:00:00Z', j.deleted
    from (values
      ('c1', 'new', null, false, null::integer, null::text, null::timestamptz, null::timestamptz),
      ('c2', 'offered', null, false, null, null, null, null),
      ('c3', 'accepted', '00000000-0000-0000-0000-0000000085a1', false, null, null, null, null),
      ('c4', 'on_the_way', '00000000-0000-0000-0000-0000000085a1', false, null, null, null, null),
      ('c5', 'arrived', '00000000-0000-0000-0000-0000000085a1', false, null, null, null, null),
      ('c6', 'accepted', '00000000-0000-0000-0000-0000000085a3', false, null, null, null, null),
      ('c7', 'accepted', '00000000-0000-0000-0000-0000000085a6', false, null, null, null, null),
      ('c8', 'accepted', '00000000-0000-0000-0000-0000000085a6', true, null, null, null, null),
      ('ca', 'accepted', '00000000-0000-0000-0000-0000000085a0', false, null, null, null, null),
      ('cb', 'accepted', '00000000-0000-0000-0000-0000000085a1', false, null, null, null, null),
      ('cc', 'done', '00000000-0000-0000-0000-0000000085a1', false, null, null, null, null),
      ('cd', 'canceled', null, false, null, null, null, null),
      ('ce', 'new', null, false, null, null, null, now()),
      ('cf', 'new', null, false, null, null, null, null),
      ('d1', 'new', null, false, null, null, now() - interval '2 days', null),
      ('d2', 'new', null, false, 9900, 'google', null, null)
    ) as j (n, status, tech, urgent, price, lead, scheduled, deleted);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000085b9', '00000000-0000-0000-0000-00000000850b', '00000000-0000-0000-0000-0000000085f9',
   '00000000-0000-0000-0000-0000000085e9', '9 Elm St', '00000000-0000-0000-0000-0000000085b0');
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by) values
  ('00000000-0000-0000-0000-00000000850a', '00000000-0000-0000-0000-0000000085c2', '00000000-0000-0000-0000-0000000085a1', '00000000-0000-0000-0000-0000000085a0'),
  ('00000000-0000-0000-0000-00000000850a', '00000000-0000-0000-0000-0000000085c2', '00000000-0000-0000-0000-0000000085a3', '00000000-0000-0000-0000-0000000085a0');
-- Dan turned job_changed off in Key Pro. Tia is in quiet hours right now.
insert into messaging.settings (business_id, user_id, category, enabled) values
  ('00000000-0000-0000-0000-00000000850a', '00000000-0000-0000-0000-0000000085a3', 'job_changed', false);
insert into messaging.quiet_hours (business_id, user_id, starts, ends) values
  ('00000000-0000-0000-0000-00000000850a', '00000000-0000-0000-0000-0000000085a6',
   ((now() at time zone 'America/New_York') - interval '1 hour')::time,
   ((now() at time zone 'America/New_York') + interval '1 hour')::time);
grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- True when the statement fails with that SQLSTATE.
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

create function pg_temp.job(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000085' || n)::uuid
$$;

-- Olive edits job n of Key Pro.
create function pg_temp.edit(n text, changes jsonb) returns jsonb language sql as $$
  select jobs.edit_job('00000000-0000-0000-0000-00000000850a', pg_temp.job(n), changes)
$$;

-- Reads as the database owner, for checks while running as the API.
create function pg_temp.row_of(n text) returns jobs.jobs language sql security definer as $$
  select * from jobs.jobs where id = pg_temp.job(n)
$$;
create function pg_temp.changed_notes(n text) returns integer language sql security definer as $$
  select count(*)::integer from messaging.notifications
   where job_id = pg_temp.job(n) and category = 'job_changed'
$$;
create function pg_temp.notes_for(n text, person uuid) returns integer language sql security definer as $$
  select count(*)::integer from messaging.notifications
   where job_id = pg_temp.job(n) and category = 'job_changed' and user_id = person
$$;
create function pg_temp.pushes_for(n text) returns integer language sql security definer as $$
  select count(*)::integer from platform.outbox
   where name = 'NotificationSaved' and payload ->> 'jobId' = pg_temp.job(n)::text
$$;
create function pg_temp.updates_of(n text) returns integer language sql security definer as $$
  select count(*)::integer from audit.log
   where table_name = 'jobs.jobs' and row_id = pg_temp.job(n) and action = 'jobs.jobs.update'
$$;

-- Edit before accept

select pg_temp.as_caller('00000000-0000-0000-0000-0000000085a0');
create temp table c1_edit as
  select pg_temp.edit('c1', '{"address": "2 Oak St, Austin", "notes": "Back door", "urgent": true}') as answer;
reset role;
select results_eq(
  $$select a.answer ->> 'outcome', (a.answer ->> 'tech_notified')::boolean,
           a.answer -> 'job' ->> 'address', (a.answer -> 'job' ->> 'number') is not null,
           j.address, j.notes, j.urgent, j.job_type_id, j.custom_fields, j.status, j.updated_at > '2026-01-01'
      from c1_edit a, pg_temp.row_of('c1') j$$,
  $$values ('edited', false, '2 Oak St, Austin', true, '2 Oak St, Austin', 'Back door', true,
            '00000000-0000-0000-0000-0000000085e1'::uuid, '{"car_make": "Honda"}'::jsonb, 'new', true)$$,
  'Given a new job, when someone with job.create edits its address, notes and urgent, then those fields are saved, the rest stay, and the answer is the numbered job with tech_notified false'
);
select is(pg_temp.changed_notes('c1'), 0,
  'Given a new job, when it is edited, then no notification is written');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000085a0');
create temp table c2_edit as select pg_temp.edit('c2', '{"notes": "Call first"}') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from c2_edit), (pg_temp.row_of('c2')).notes,
           (select count(*)::integer from dispatch.job_offers
             where job_id = pg_temp.job('c2') and answer is null),
           (select count(*)::integer from messaging.notifications where job_id = pg_temp.job('c2'))$$,
  $$values ('edited', 'Call first', 2, 0)$$,
  'Given an offered job, when it is edited, then the change is saved, its offers stay open, and no offered tech gets a notification'
);

-- Edit after accept tells the tech

select pg_temp.as_caller('00000000-0000-0000-0000-0000000085a0');
create temp table c3_edit as select pg_temp.edit('c3', '{"address": "3 Pine St, Austin"}') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from c3_edit), (select (answer ->> 'tech_notified')::boolean from c3_edit),
           (pg_temp.row_of('c3')).address,
           pg_temp.notes_for('c3', '00000000-0000-0000-0000-0000000085a1'), pg_temp.changed_notes('c3')$$,
  $$values ('edited', true, '3 Pine St, Austin', 1, 1)$$,
  'Given an accepted job, when the owner edits it, then the change is saved, the job''s tech gets one job_changed notification for this job, and the answer says tech_notified true'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000085a0');
select is(pg_temp.edit('c4', '{"urgent": true}') ->> 'tech_notified', 'true',
  'Given a job on the way, when the owner edits it, then the answer says tech_notified true');
select is(pg_temp.edit('c5', '{"urgent": true}') ->> 'tech_notified', 'true',
  'Given an arrived job, when the owner edits it, then the answer says tech_notified true');
reset role;
select results_eq(
  $$select pg_temp.notes_for('c4', '00000000-0000-0000-0000-0000000085a1'), pg_temp.changed_notes('c4'),
           pg_temp.notes_for('c5', '00000000-0000-0000-0000-0000000085a1'), pg_temp.changed_notes('c5')$$,
  $$values (1, 1, 1, 1)$$,
  'Given a job on the way or arrived, when the owner edits it, then the job''s tech gets one job_changed notification'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000085a0');
create temp table c6_edit as select pg_temp.edit('c6', '{"notes": "Dog in yard"}') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from c6_edit), (select (answer ->> 'tech_notified')::boolean from c6_edit),
           (pg_temp.row_of('c6')).notes, pg_temp.changed_notes('c6'), pg_temp.pushes_for('c6')$$,
  $$values ('edited', false, 'Dog in yard', 0, 0)$$,
  'Given a taken job whose tech turned job_changed off in that business, when it is edited, then the change is saved, no notification is written and tech_notified is false'
);

-- Pushes go through the outbox in the same transaction

select results_eq(
  $$select count(*)::integer, min(o.payload ->> 'userId'), min(o.payload ->> 'category'),
           bool_and(o.business_id = '00000000-0000-0000-0000-00000000850a'
                    and o.payload ->> 'notificationId' = n.id::text)
      from platform.outbox o
      join messaging.notifications n on n.job_id = pg_temp.job('c3') and n.category = 'job_changed'
     where o.name = 'NotificationSaved' and o.payload ->> 'jobId' = pg_temp.job('c3')::text$$,
  $$values (1, '00000000-0000-0000-0000-0000000085a1', 'job_changed', true)$$,
  'Given a taken job, when it is edited and the notification should push, then one NotificationSaved outbox row is written in the same transaction'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000085a0');
create temp table quiet_edits as
  select pg_temp.edit('c7', '{"notes": "Side gate"}') as c7, pg_temp.edit('c8', '{"notes": "Side gate"}') as c8;
reset role;
select results_eq(
  $$select pg_temp.notes_for('c7', '00000000-0000-0000-0000-0000000085a6'), pg_temp.pushes_for('c7')$$,
  $$values (1, 0)$$,
  'Given a taken job that is not urgent, when it is edited in the tech''s quiet hours, then the notification is saved with no outbox row'
);
select results_eq(
  $$select pg_temp.notes_for('c8', '00000000-0000-0000-0000-0000000085a6'), pg_temp.pushes_for('c8')$$,
  $$values (1, 1)$$,
  'Given an urgent taken job, when it is edited in the tech''s quiet hours, then the notification still pushes (one outbox row)'
);

-- The owner's own job

select pg_temp.as_caller('00000000-0000-0000-0000-0000000085a0');
create temp table ca_edit as select pg_temp.edit('ca', '{"notes": "Mine"}') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from ca_edit), (select (answer ->> 'tech_notified')::boolean from ca_edit),
           (pg_temp.row_of('ca')).notes, pg_temp.changed_notes('ca'), pg_temp.pushes_for('ca')$$,
  $$values ('edited', false, 'Mine', 0, 0)$$,
  'Given a job the owner holds (I''ll take it), when the owner edits it, then no notification is written'
);

-- An edit that changes nothing

select pg_temp.as_caller('00000000-0000-0000-0000-0000000085a0');
create temp table cb_edit as
  select pg_temp.edit('cb', '{"address": "1 Main St, Austin", "notes": "Gate 42", "urgent": false,
                              "job_type_id": "00000000-0000-0000-0000-0000000085e1",
                              "custom_fields": {"car_make": "Honda"}, "scheduled_at": null,
                              "quoted_price_cents": null, "lead_source": null}') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from cb_edit), (select (answer ->> 'tech_notified')::boolean from cb_edit),
           (pg_temp.row_of('cb')).updated_at = '2026-01-01T00:00:00Z', pg_temp.updates_of('cb'),
           pg_temp.changed_notes('cb'), pg_temp.pushes_for('cb')$$,
  $$values ('edited', false, true, 0, 0, 0)$$,
  'Given a taken job, when an edit sends the values it already has, then nothing is written (no updated_at change, no audit row, no notification)'
);

-- Audit (ADR 0011: address, notes and custom fields are personal, kept as "changed")

select results_eq(
  $$select l.changed_columns, l.before ->> 'address', l.after ->> 'address', l.before ->> 'notes',
           l.after ->> 'notes', l.before ->> 'urgent', l.after ->> 'urgent', l.actor_user_id
      from audit.log l
     where l.table_name = 'jobs.jobs' and l.row_id = pg_temp.job('c1') and l.action = 'jobs.jobs.update'$$,
  $$values (array['address', 'notes', 'updated_at', 'urgent'], 'changed', 'changed', 'changed', 'changed',
            'false', 'true', '00000000-0000-0000-0000-0000000085a0'::uuid)$$,
  'Given a job, when it is edited, then the audit log has the changed fields before and after, personal fields as changed'
);

-- Job type and custom fields

select pg_temp.as_caller('00000000-0000-0000-0000-0000000085a0');
create temp table cf_edit as
  select pg_temp.edit('cf', '{"job_type_id": "00000000-0000-0000-0000-0000000085e2", "custom_fields": {"doors": 3}}') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from cf_edit), (select answer -> 'job' ->> 'job_type_id' from cf_edit),
           (pg_temp.row_of('cf')).job_type_id, (pg_temp.row_of('cf')).custom_fields$$,
  $$values ('edited', '00000000-0000-0000-0000-0000000085e2', '00000000-0000-0000-0000-0000000085e2'::uuid,
            '{"doors": 3}'::jsonb)$$,
  'Given a job, when its job type and custom fields are edited, then both are saved'
);
select results_eq(
  $$select l.changed_columns, l.before ->> 'job_type_id', l.after ->> 'job_type_id',
           l.before ->> 'custom_fields', l.after ->> 'custom_fields'
      from audit.log l
     where l.table_name = 'jobs.jobs' and l.row_id = pg_temp.job('cf') and l.action = 'jobs.jobs.update'$$,
  $$values (array['custom_fields', 'duration_minutes', 'job_type_id', 'updated_at'], '00000000-0000-0000-0000-0000000085e1',
            '00000000-0000-0000-0000-0000000085e2', 'changed', 'changed')$$,
  'Given a job type and custom fields edit, when the audit log is read, then the job type is kept and the custom fields are written as changed'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000085a0');
select results_eq(
  $$select pg_temp.edit('c1', '{"job_type_id": "00000000-0000-0000-0000-0000000085e9", "custom_fields": {}, "notes": "Other"}') ->> 'outcome',
           pg_temp.edit('c1', '{"job_type_id": "00000000-0000-0000-0000-0000000085e3", "custom_fields": {}, "notes": "Other"}') ->> 'outcome',
           (pg_temp.row_of('c1')).job_type_id, (pg_temp.row_of('c1')).notes$$,
  $$values ('unknown_job_type', 'unknown_job_type', '00000000-0000-0000-0000-0000000085e1'::uuid, 'Back door')$$,
  'Given a job type of another business or a deleted one, when a job is edited to it, then the answer is unknown_job_type and nothing changes'
);

-- Scheduled time

select results_eq(
  $$select pg_temp.edit('c1', jsonb_build_object('scheduled_at', now() - interval '10 minutes', 'notes', 'Late')) ->> 'outcome',
           (pg_temp.row_of('c1')).scheduled_at, (pg_temp.row_of('c1')).notes$$,
  $$values ('scheduled_in_past', null::timestamptz, 'Back door')$$,
  'Given a job, when scheduled_at is set more than 5 minutes in the past, then the answer is scheduled_in_past and nothing changes'
);
select results_eq(
  $$select pg_temp.edit('d1', jsonb_build_object('scheduled_at', now() - interval '2 days', 'notes', 'Still on')) ->> 'outcome',
           (pg_temp.row_of('d1')).notes$$,
  $$values ('edited', 'Still on')$$,
  'Given a job with an old past time, when the edit leaves that time as it is, then it is not refused'
);

-- Clearing

select results_eq(
  $$select pg_temp.edit('d2', '{"quoted_price_cents": null, "lead_source": null, "notes": null}') ->> 'outcome',
           (pg_temp.row_of('d2')).quoted_price_cents, (pg_temp.row_of('d2')).lead_source,
           (pg_temp.row_of('d2')).notes$$,
  $$values ('edited', null::integer, null::text, null::text)$$,
  'Given a job, when quoted price, lead source and notes are sent as null, then they are cleared'
);

-- Refused

select results_eq(
  $$select pg_temp.edit('cc', '{"notes": "Too late"}') ->> 'outcome',
           pg_temp.edit('cd', '{"notes": "Too late"}') ->> 'outcome',
           (pg_temp.row_of('cc')).notes, (pg_temp.row_of('cd')).notes,
           pg_temp.updates_of('cc') + pg_temp.updates_of('cd')$$,
  $$values ('illegal', 'illegal', 'Gate 42', 'Gate 42', 0)$$,
  'Given a done or canceled job, when it is edited, then the answer is illegal and nothing changes'
);
select results_eq(
  $$select pg_temp.edit('b9', '{"notes": "Not mine"}') ->> 'outcome',
           pg_temp.edit('ce', '{"notes": "Gone"}') ->> 'outcome',
           pg_temp.edit('ff', '{"notes": "Nobody"}') ->> 'outcome'$$,
  $$values ('not_found', 'not_found', 'not_found')$$,
  'Given a job of another business, a deleted job or no such job, when it is edited, then the answer is not_found'
);
reset role;
select results_eq(
  $$select (select address from jobs.jobs where id = pg_temp.job('b9')), (pg_temp.row_of('ce')).notes$$,
  $$values ('9 Elm St', 'Gate 42')$$,
  'Given an edit answered not_found, when the jobs are read, then nothing changed'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000085a0');
select ok(
  pg_temp.fails_with($$select jobs.edit_job('00000000-0000-0000-0000-00000000850b', pg_temp.job('b9'), '{"notes": "Other"}')$$, '42501'),
  'Given an owner of another business, when they edit its job under that business, then it is refused (42501)'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000085a1');
select ok(
  pg_temp.fails_with($$select pg_temp.edit('c3', '{"notes": "Tech wrote this"}')$$, '42501'),
  'Given a tech without job.create, when they edit a job, even their own, then it is refused (42501)'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000085a5');
select ok(
  pg_temp.fails_with($$select pg_temp.edit('c1', '{"notes": "Cal wrote this"}')$$, '42501'),
  'Given someone with job.create but not job.view_all (a custom role), when they edit, then it is refused (42501), since the answer is the whole job'
);
reset role;
select results_eq(
  $$select (pg_temp.row_of('c3')).notes, (pg_temp.row_of('c1')).notes$$,
  $$values ('Gate 42', 'Back door')$$,
  'Given a refused edit, when the jobs are read, then nothing changed'
);

-- Grants

-- B204: a 4th argument, allow_overlap (default false), so the signature changed.
select ok(
  case when to_regprocedure('jobs.edit_job(uuid,uuid,jsonb,boolean)') is null then false
       else has_function_privilege('jovi_api', 'jobs.edit_job(uuid,uuid,jsonb,boolean)', 'execute')
            and not has_function_privilege('authenticated', 'jobs.edit_job(uuid,uuid,jsonb,boolean)', 'execute') end,
  'Given jobs.edit_job, when its grants are read, then only the API role runs it'
);
select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, 'messaging.notify_job_changed(uuid,uuid,uuid)', 'execute')),
  '{}'::text[],
  'Given messaging.notify_job_changed, when its grants are read, then no app role runs it (not security definer; only jobs.edit_job calls it)'
);

select * from finish();
rollback;
