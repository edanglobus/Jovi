-- B738: the packs' vehicle and lock questions are optional in businesses made before too.
-- Spec: agent-os/specs/2026-12-26-2000-job-type-questions. The migration itself runs again over older rows.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);

insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000230a', 'Key Pro', 'America/New_York', 40);
insert into jobs.job_types (business_id, key, name, icon, duration_minutes, fields, sort, trade_pack,
                            deleted_at)
select '00000000-0000-0000-0000-00000000230a', key, name, 'key', 60, fields::jsonb, sort, pack, archived
  from (values
    ('car_key', 'Car key', '[{"key": "vehicle_make", "label": "Vehicle make", "type": "text", "required": true}, {"key": "vehicle_model", "label": "Vehicle model", "type": "text", "required": true}]', 0, 'locksmith', null::timestamptz),
    ('rekey', 'Rekey', '[{"key": "lock_count", "label": "Number of locks", "type": "number", "required": true}]', 1, 'locksmith', null),
    ('rekey', 'Archived', '[{"key": "lock_count", "label": "Number of locks", "type": "number", "required": true}]', 2, 'locksmith', now()),
    ('other', 'Other', '[{"key": "what", "label": "What is the job?", "type": "text", "required": true}]', 3, 'locksmith', null)
  ) rows (key, name, fields, sort, pack, archived);

\ir ../migrations/20261227193000_questions_do_not_block.sql

select results_eq(
  $$ select name, jsonb_path_query_array(fields, '$[*].key')::text,
            jsonb_path_query_array(fields, '$[*].required')::text
       from jobs.job_types
      where business_id = '00000000-0000-0000-0000-00000000230a' order by sort $$,
  $$ values ('Car key', '["vehicle_make", "vehicle_model"]', '[false, false]'),
            ('Rekey', '["lock_count"]', '[false]'),
            ('Archived', '["lock_count"]', '[true]'),
            ('Other', '["what"]', '[true]') $$,
  'Given a business made before, when the migration has run, then its vehicle and lock questions are optional, and Other''s is still required');

select * from finish();
rollback;
