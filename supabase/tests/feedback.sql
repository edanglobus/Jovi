-- B327 acceptance "Permissions" (database side) and the database half of "Send" and "Email to
-- support": support.feedback, support.send_feedback and support.feedback_email.
-- Spec: agent-os/specs/2026-12-22-0500-feedback
-- The API sends feedback as support.send_feedback under the role jovi_api with the caller's
-- claims, and reads support.feedback_email with no caller (asSystem). Rows are read as the
-- database owner. Every call to a new function goes through pg_temp.answer, so one red line does
-- not stop the rest of the plan.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000003270' || s)::uuid
$$;

-- Fixtures, as the database owner. Olive owns Lock Pros; Dani and Rae are its techs (Rae is
-- removed later). Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a0'), '+15550327010', now()),
  (pg_temp.id('a1'), '+15550327011', now()),
  (pg_temp.id('a2'), '+15550327012', now()),
  (pg_temp.id('b0'), '+15550327020', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a0'), '+15550327010', 'Olive'),
  (pg_temp.id('a1'), '+15550327011', 'Dani'),
  (pg_temp.id('a2'), '+15550327012', 'Rae'),
  (pg_temp.id('b0'), '+15550327020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('0a'), 'Lock Pros', 'America/Chicago', 40),
  (pg_temp.id('0b'), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad'), pg_temp.id('0a'), 'owner', 'Owner'),
  (pg_temp.id('ae'), pg_temp.id('0a'), 'technician', 'Technician'),
  (pg_temp.id('bd'), pg_temp.id('0b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('0a'), pg_temp.id('ad'), key from identity.permissions
  union all
  select pg_temp.id('0b'), pg_temp.id('bd'), key from identity.permissions
  union all
  select pg_temp.id('0a'), pg_temp.id('ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  (pg_temp.id('0a'), pg_temp.id('a0'), pg_temp.id('ad'), null, true),
  (pg_temp.id('0a'), pg_temp.id('a1'), pg_temp.id('ae'), 40, true),
  (pg_temp.id('0a'), pg_temp.id('a2'), pg_temp.id('ae'), 40, true),
  (pg_temp.id('0b'), pg_temp.id('b0'), pg_temp.id('bd'), null, true);

grant usage on schema extensions to jovi_api, authenticated, anon;

-- Runs as the API for one caller (null: no caller, like asSystem).
create function pg_temp.as_api(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    coalesce(json_build_object('sub', person, 'role', 'authenticated')::text, ''), true);
  execute 'set local role jovi_api';
end
$$;

-- Runs as a signed-in user straight on the database (PostgREST style).
create function pg_temp.as_user(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end
$$;

-- A statement's jsonb answer, or its SQLSTATE when it fails (a missing function too).
create function pg_temp.answer(statement text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  execute statement into result;
  return result;
exception when others then
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;

-- The SQLSTATE of a statement, or 'ok' when it runs.
create function pg_temp.state_of(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;

-- Which roles may run a function; null when the function does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;

-- support.send_feedback as the current caller, to a business, with good feedback.
create function pg_temp.send(business text, feedback_text text default 'The close button is hard to find')
returns jsonb language sql as $$
  select pg_temp.answer(format(
    'select support.send_feedback(%L, %L, %L, %L, %L)',
    pg_temp.id(business), feedback_text, 'me/help', '1.4.0+52', 'iPhone 15, iOS 18.2'))
$$;

-- Feedback rows of a business, as the owner (0 when the table does not exist).
create function pg_temp.rows_of(business text) returns bigint language plpgsql as $$
begin
  return (select count(*) from support.feedback where business_id = pg_temp.id(business));
exception when others then
  return 0;
end
$$;

-- One feedback row as jsonb, as the owner (null when missing or the table does not exist).
create function pg_temp.row_of(feedback text) returns jsonb language sql as $$
  select pg_temp.answer(format('select to_jsonb(f) from support.feedback f where f.id::text = %L',
                               feedback))
$$;

-- Send

create temp table outbox_before on commit drop as select id from platform.outbox;
select pg_temp.as_api(pg_temp.id('a1'));
create temp table dani_sent on commit drop as select pg_temp.send('0a') as answer;
reset role;
select set_config('request.jwt.claims', '', true);

select is(
  (select jsonb_build_object(
     'outcome', s.answer ->> 'outcome',
     'row', pg_temp.row_of(s.answer ->> 'id') - 'id' - 'created_at',
     'created_at_matches',
       (pg_temp.row_of(s.answer ->> 'id') ->> 'created_at')::timestamptz
         = (s.answer ->> 'created_at')::timestamptz)
     from dani_sent s),
  jsonb_build_object(
    'outcome', 'sent',
    'row', jsonb_build_object('business_id', pg_temp.id('0a'), 'user_id', pg_temp.id('a1'),
                              'text', 'The close button is hard to find', 'screen', 'me/help',
                              'app_version', '1.4.0+52', 'device', 'iPhone 15, iOS 18.2'),
    'created_at_matches', true),
  'Given a tech of business A and good feedback, when support.send_feedback runs as the API for them, then it answers sent with the id and created_at of one support.feedback row of A holding the text, screen, app version, device and the tech as sender'
);

select is(
  (select jsonb_agg(jsonb_build_object('name', o.name, 'business', o.business_id,
                                       'payload', o.payload))
     from platform.outbox o where o.id not in (select id from outbox_before)),
  (select jsonb_build_array(jsonb_build_object(
     'name', 'FeedbackSent', 'business', pg_temp.id('0a'),
     'payload', jsonb_build_object('feedbackId', s.answer ->> 'id')))
     from dani_sent s),
  'Given feedback was saved, when the transaction commits, then one FeedbackSent outbox row of A carries {feedbackId} and nothing else'
);

select pg_temp.as_api(pg_temp.id('a1'));
create temp table too_long on commit drop as select pg_temp.send('0a', repeat('x', 2001)) as answer;
reset role;
select is(
  (select jsonb_build_object('answer', answer, 'rows', pg_temp.rows_of('0a')) from too_long),
  jsonb_build_object('answer', jsonb_build_object('sqlstate', '23514'), 'rows', 1),
  'Given a text of 2001 characters, when support.send_feedback runs, then the table check refuses it and no row is saved'
);

-- Permissions

select pg_temp.as_api(pg_temp.id('b0'));
create temp table bob_sent on commit drop as select pg_temp.send('0a') as answer;
reset role;
select is(
  (select jsonb_build_object('answer', answer, 'rows', pg_temp.rows_of('0a')) from bob_sent),
  '{"answer": {"outcome": "not_found"}, "rows": 1}'::jsonb,
  'Given a member of business B only, when they send feedback to business A, then support.send_feedback answers not_found and no row is saved'
);

-- Olive (owner) sends one; Bob sends one to his own business. Rae sends one, then is removed.
select pg_temp.as_api(pg_temp.id('a0'));
select pg_temp.send('0a') ->> 'outcome' as olive_sent;
select pg_temp.as_api(pg_temp.id('b0'));
select pg_temp.send('0b') ->> 'outcome' as bob_own;
select pg_temp.as_api(pg_temp.id('a2'));
create temp table rae_sent on commit drop as select pg_temp.send('0a') as answer;
reset role;
select set_config('request.jwt.claims', '', true);
update identity.memberships set active = false, deleted_at = now()
 where business_id = pg_temp.id('0a') and user_id = pg_temp.id('a2');

select pg_temp.as_api(pg_temp.id('a2'));
create temp table rae_after on commit drop as select pg_temp.send('0a') as answer;
reset role;
select is(
  (select jsonb_build_object('before', (select answer ->> 'outcome' from rae_sent),
                             'after', answer, 'rows', pg_temp.rows_of('0a'))
     from rae_after),
  '{"before": "sent", "after": {"outcome": "not_found"}, "rows": 3}'::jsonb,
  'Given a person removed from business A after their token was issued, when they send feedback to A, then support.send_feedback answers not_found (membership is checked live) and no row is saved'
);

-- support.sender_is_member as the current caller (the API asks it before any count is spent).
create function pg_temp.is_member(business text) returns jsonb language sql as $$
  select pg_temp.answer(format('select to_jsonb(support.sender_is_member(%L))', pg_temp.id(business)))
$$;
select pg_temp.as_api(pg_temp.id('a1'));
create temp table member_dani on commit drop as select pg_temp.is_member('0a') as answer;
select pg_temp.as_api(pg_temp.id('b0'));
create temp table member_bob on commit drop as select pg_temp.is_member('0a') as answer;
select pg_temp.as_api(pg_temp.id('a2'));
create temp table member_rae on commit drop as select pg_temp.is_member('0a') as answer;
select pg_temp.as_api(null);
create temp table member_none on commit drop as select pg_temp.is_member('0a') as answer;
reset role;
select is(
  jsonb_build_object('dani', (select answer from member_dani), 'bob', (select answer from member_bob),
                     'rae', (select answer from member_rae), 'none', (select answer from member_none),
                     'runners', pg_temp.runners('support.sender_is_member(uuid)')),
  '{"dani": true, "bob": false, "rae": false, "none": false, "runners": ["jovi_api"]}'::jsonb,
  'Given support.sender_is_member, when a live member, a member of another business, a removed member and no caller ask about A, then only the live member is true; only jovi_api may call it'
);

select pg_temp.as_user(pg_temp.id('a1'));
create temp table dani_sees on commit drop as
  select pg_temp.answer('select jsonb_agg(user_id order by created_at) from support.feedback') as seen;
select pg_temp.as_user(pg_temp.id('a0'));
create temp table olive_sees on commit drop as
  select pg_temp.answer('select jsonb_agg(user_id order by created_at) from support.feedback') as seen;
select pg_temp.as_user(pg_temp.id('b0'));
create temp table bob_sees on commit drop as
  select pg_temp.answer(format('select coalesce(jsonb_agg(user_id), %L::jsonb) from support.feedback where business_id = %L',
                               '[]', pg_temp.id('0a'))) as seen;
reset role;
select is(
  jsonb_build_object('dani', (select seen from dani_sees), 'olive', (select seen from olive_sees),
                     'bob_in_a', (select seen from bob_sees)),
  jsonb_build_object('dani', jsonb_build_array(pg_temp.id('a1')),
                     'olive', jsonb_build_array(pg_temp.id('a0')),
                     'bob_in_a', '[]'::jsonb),
  'Given the database (RLS), when a tech of A selects support.feedback, then they see only their own rows of A; the owner of A sees no one else''s rows, and a member of B sees no rows of A'
);

-- Straight writes, as a signed-in user and as the API (each its own statement and role).
select pg_temp.as_user(pg_temp.id('a1'));
create temp table user_insert on commit drop as
  select pg_temp.state_of(format('insert into support.feedback (business_id, user_id, text, screen, app_version, device) values (%L, %L, %L, %L, %L, %L)',
                           pg_temp.id('0a'), pg_temp.id('a1'), 'hi', 'me/help', '1.0', 'phone')) as state;
create temp table user_update on commit drop as
  select pg_temp.state_of('update support.feedback set text = ''changed''') as state;
create temp table user_delete on commit drop as
  select pg_temp.state_of('delete from support.feedback') as state;
select pg_temp.as_api(pg_temp.id('a1'));
create temp table api_insert on commit drop as
  select pg_temp.state_of(format('insert into support.feedback (business_id, user_id, text, screen, app_version, device) values (%L, %L, %L, %L, %L, %L)',
                           pg_temp.id('0a'), pg_temp.id('a1'), 'hi', 'me/help', '1.0', 'phone')) as state;
create temp table api_update on commit drop as
  select pg_temp.state_of('update support.feedback set text = ''changed''') as state;
create temp table api_delete on commit drop as
  select pg_temp.state_of('delete from support.feedback') as state;
reset role;
select is(
  jsonb_build_array((select state from user_insert), (select state from user_update),
                    (select state from user_delete), (select state from api_insert),
                    (select state from api_update), (select state from api_delete),
                    pg_temp.rows_of('0a')),
  '["42501", "42501", "42501", "42501", "42501", "42501", 3]'::jsonb,
  'Given the database, when any signed-in user or jovi_api tries to insert, update or delete support.feedback directly, then it is refused'
);

select is(
  jsonb_build_array(
    pg_temp.runners('support.send_feedback(uuid,text,text,text,text)'),
    pg_temp.runners('support.feedback_email(uuid)')),
  '[["jovi_api"], ["jovi_api"]]'::jsonb,
  'Given roles authenticated, anon and service_role, when they call support.send_feedback or support.feedback_email, then they are refused; only jovi_api may call them'
);

-- Email facts

select pg_temp.as_api(null);
create temp table dani_email on commit drop as
  select pg_temp.answer(format('select support.feedback_email(%L)',
                               (select answer ->> 'id' from dani_sent))) as answer;
create temp table rae_email on commit drop as
  select pg_temp.answer(format('select support.feedback_email(%L)',
                               (select answer ->> 'id' from rae_sent))) as answer;
create temp table missing_email on commit drop as
  select pg_temp.answer(format('select support.feedback_email(%L)', pg_temp.id('99'))) as answer;
reset role;

select is(
  (select answer - 'createdAt' from dani_email),
  jsonb_build_object(
    'outcome', 'found', 'feedbackId', (select answer ->> 'id' from dani_sent),
    'businessId', pg_temp.id('0a'), 'businessName', 'Lock Pros',
    'senderId', pg_temp.id('a1'), 'senderName', 'Dani',
    'screen', 'me/help', 'appVersion', '1.4.0+52', 'device', 'iPhone 15, iOS 18.2',
    'text', 'The close button is hard to find'),
  'Given feedback was saved, when support.feedback_email runs as the system, then it answers the business name and id, the sender''s name and id, screen, app version, device, text and feedback id'
);

select is(
  (select jsonb_build_object('outcome', answer ->> 'outcome', 'senderId', answer -> 'senderId',
                             'senderName', answer -> 'senderName')
     from rae_email),
  jsonb_build_object('outcome', 'found', 'senderId', pg_temp.id('a2'), 'senderName', null),
  'Given the sender was removed from the business after sending, when support.feedback_email runs, then it still answers found, with no sender name'
);

select is(
  (select answer from missing_email),
  '{"outcome": "not_found"}'::jsonb,
  'Given a feedback id that does not exist, when support.feedback_email runs, then it answers not_found'
);

-- Erase (B232 owner erase and B323 Delete my account): text and device blanked, row kept.

create function pg_temp.kept(feedback text) returns jsonb language sql as $$
  select pg_temp.row_of(feedback) - 'id' - 'created_at' - 'business_id'
$$;

-- Olive erases Rae (removed above) from Lock Pros. Then Dani deletes her own account.
select pg_temp.as_api(pg_temp.id('a0'));
create temp table rae_erase on commit drop as
  select pg_temp.answer(format('select identity.erase_member(%L, %L)', pg_temp.id('0a'),
                               pg_temp.id('a2'))) ->> 'outcome' as outcome;
reset role;
select is(
  jsonb_build_object('outcome', (select outcome from rae_erase),
                     'rae', pg_temp.kept((select answer ->> 'id' from rae_sent)),
                     'dani', pg_temp.kept((select answer ->> 'id' from dani_sent)) ->> 'text'),
  jsonb_build_object('outcome', 'erased',
                     'rae', jsonb_build_object('user_id', pg_temp.id('a2'), 'text', 'Removed',
                                               'screen', 'me/help', 'app_version', '1.4.0+52',
                                               'device', 'Removed'),
                     'dani', 'The close button is hard to find'),
  'Given a person who sent feedback to A, when the owner erases them (B232), then their feedback rows of A keep sender, screen and app version, text and device become Removed, and other senders'' rows do not change'
);

select pg_temp.as_api(pg_temp.id('a1'));
create temp table dani_delete on commit drop as
  select pg_temp.answer('select identity.delete_my_account(true)') ->> 'outcome' as outcome;
reset role;
select is(
  jsonb_build_object('outcome', (select outcome from dani_delete),
                     'dani', pg_temp.kept((select answer ->> 'id' from dani_sent)),
                     'olive', pg_temp.answer(format('select to_jsonb(f.text) from support.feedback f where f.user_id = %L',
                                                    pg_temp.id('a0')))),
  jsonb_build_object('outcome', 'deleted',
                     'dani', jsonb_build_object('user_id', pg_temp.id('a1'), 'text', 'Removed',
                                                'screen', 'me/help', 'app_version', '1.4.0+52',
                                                'device', 'Removed'),
                     'olive', 'The close button is hard to find'),
  'Given a person who sent feedback, when they delete their account (B323), then it answers deleted (the sender reference does not block it) and their feedback rows keep the sender with text and device Removed'
);

select * from finish();
rollback;
