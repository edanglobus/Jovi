-- Accept, status, hand back, close and "who sees the customer" become a core that takes the person
-- (named *_as) and the app's door that checks who asks (B662). A link page will call the cores for a
-- person with no login. The doors keep their names, errors and order of checks.
-- Spec: agent-os/specs/2026-12-25-2200-job-by-link (ADR 0024)

-- Who acts --------------------------------------------------------------------------------------

-- The person a core acts for when they are not the caller, for the audit log, job events and ledger
-- lines. One row per transaction, gone before the core answers, so it is never seen committed; an
-- error takes it back with everything else. A table and not a setting: any role can set a setting.
-- No business_id, no audit trigger, no grant. Unlogged: nothing here outlives its transaction.
create unlogged table platform.acting_person (
  txid xid8 primary key,
  person uuid not null
);
alter table platform.acting_person enable row level security;
revoke all on platform.acting_person from public, anon, authenticated, service_role, jovi_api;

-- Answers the person, refuses null (22004): a core that forgot its person must not go on as the caller, or as the
-- holder of a job with no tech. Every *_as asks it first, bar the two that tell who sees what (below).
-- Granted to no one.
create function platform.need_person(person uuid) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  if need_person.person is null then
    raise exception 'a core needs the person it acts for' using errcode = 'null_value_not_allowed';
  end if;
  return need_person.person;
end
$$;

-- From here the writes of this transaction are this person's, until platform.stop_acting(). A core
-- calls it right before its first write. Writes nothing when the caller is the person, as in the app.
-- Cores never call each other between the two. Granted to no one.
create function platform.act_as(person uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform platform.need_person(act_as.person);
  if act_as.person is distinct from auth.uid() then
    insert into platform.acting_person (txid, person)
    values (pg_catalog.pg_current_xact_id(), act_as.person);
  end if;
end
$$;

-- Ends platform.act_as: a core calls it after its last write. Granted to no one.
create function platform.stop_acting() returns void
language sql set search_path = '' as $$
  delete from platform.acting_person a where a.txid = pg_catalog.pg_current_xact_id()
$$;

-- Who a write is by: the person a core acts for, else the caller. Never for a permission check.
-- Granted to no one.
create function platform.acting_user_id() returns uuid
language sql stable set search_path = '' as $$
  select coalesce((select a.person from platform.acting_person a
                    where a.txid = pg_catalog.pg_current_xact_id_if_assigned()), auth.uid())
$$;

-- As 20261212231500, but the actor is platform.acting_user_id().
create or replace function audit.capture_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  changed jsonb := to_jsonb(coalesce(new, old));
  audited text := format('%s.%s', tg_table_schema, tg_table_name);
  old_row jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  new_row jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  columns text[];
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(n.key order by n.key), '{}') into columns
      from jsonb_each(new_row) n
     where n.value is distinct from old_row -> n.key;
    -- Only the changed columns, so an unchanged personal column is not marked "changed".
    old_row := (select coalesce(jsonb_object_agg(o.key, o.value), '{}'::jsonb)
                  from jsonb_each(old_row) o where o.key = any(columns));
    new_row := (select coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb)
                  from jsonb_each(new_row) n where n.key = any(columns));
    -- Nothing changed, nothing to log.
    if columns = '{}' then
      return null;
    end if;
  else
    select array_agg(k order by k) into columns from jsonb_object_keys(changed) k;
  end if;

  insert into audit.log (business_id, actor_user_id, action, table_name, row_id, changed_columns,
                         before, after)
  values (
    -- A business row is its own business. Any other table must have business_id, or this fails.
    case when (tg_table_schema, tg_table_name) = ('identity', 'businesses')
      then (changed ->> 'id')::uuid else (changed ->> 'business_id')::uuid end,
    platform.acting_user_id(),
    format('%s.%s.%s', tg_table_schema, tg_table_name, lower(tg_op)),
    audited,
    (changed ->> 'id')::uuid,
    columns,
    audit.mask(audited, old_row),
    audit.mask(audited, new_row)
  );
  return null;
end
$$;

-- As 20261214030000, but the event is by platform.acting_user_id().
create or replace function jobs.record_status_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  point jsonb := nullif(current_setting('jobs.event_point', true), '')::jsonb;
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into jobs.job_events (business_id, job_id, from_status, to_status, user_id, lat, lng, accuracy_m)
    values (new.business_id, new.id, case when tg_op = 'UPDATE' then old.status end, new.status,
            platform.acting_user_id(), (point ->> 'lat')::float8, (point ->> 'lng')::float8,
            (point ->> 'accuracy_m')::float8);
  end if;
  return null;
end
$$;

-- As 20261214040000, but the line is made by platform.acting_user_id().
create or replace function ledger.record_job_close(business uuid, tech uuid, job uuid, cents bigint)
returns void
language sql security definer set search_path = '' as $$
  insert into ledger.entries (business_id, tech_id, job_id, kind, cents, created_by)
  values (record_job_close.business, record_job_close.tech, record_job_close.job, 'job',
          record_job_close.cents, platform.acting_user_id())
$$;

-- Who sees the customer --------------------------------------------------------------------------

-- The businesses where this person's role holds the action: platform.my_business_ids_with for a named
-- person, as platform.person_can is for platform.can. plpgsql, so its plan is kept: as plain SQL it was
-- planned again on each call (30 times slower). Granted to no one.
create function platform.person_business_ids_with(person uuid, permission_key text) returns uuid[]
language plpgsql stable set search_path = '' as $$
begin
  return (
  select coalesce(array_agg(m.business_id), '{}')
    from identity.memberships m
    join identity.businesses b on b.id = m.business_id and b.deleted_at is null
    join identity.roles r on r.business_id = m.business_id and r.id = m.role_id and r.deleted_at is null
    join identity.users u on u.id = m.user_id and u.deleted_at is null
    join identity.role_permissions rp
      on rp.business_id = m.business_id and rp.role_id = m.role_id and rp.deleted_at is null
   where m.user_id = person_business_ids_with.person
     and m.active
     and m.deleted_at is null
     and rp.permission_key = person_business_ids_with.permission_key);
end
$$;

-- As 20261214184500, through the function above.
create or replace function platform.my_business_ids_with(permission_key text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select platform.person_business_ids_with(auth.uid(), my_business_ids_with.permission_key)
$$;

-- The core of jobs.sees_customer: true when this person may see the customer of this job (name, phone,
-- email, address, notes, custom fields, who a document is billed to): customer.view in its business,
-- or their own open job. see_customers is platform.person_business_ids_with(person, 'customer.view'),
-- read once by the caller. The status decides, not closed_at. A null person holds no job. No `set`, so
-- a list can inline it.
create function jobs.sees_customer_as(job jobs.jobs, person uuid, see_customers uuid[]) returns boolean
language sql stable as $$
  select coalesce(job.business_id = any (see_customers), false)
      or coalesce(job.tech_id = person and job.status in ('accepted', 'on_the_way', 'arrived'),
                  false)
$$;

-- As 20261223204000, for the caller. No `set`, so a list can inline it.
create or replace function jobs.sees_customer(job jobs.jobs, see_customers uuid[]) returns boolean
language sql stable as $$
  select jobs.sees_customer_as(job, auth.uid(), see_customers)
$$;

-- The one rule: the jobs whose saved customer is hidden from this person, with what they typed. Jobs
-- they added, in businesses where they lack customer.view (read live). A null person finds none, which
-- reads as "nothing hidden": ask platform.need_person first. No `set`, so a query inlines it.
create function jobs.typed_contacts_as(person uuid)
returns table (business_id uuid, job_id uuid, name text, email text)
language sql stable as $$
  select a.business_id, a.job_id, a.customer_name, a.customer_email
    from jobs.tech_adds a
   where a.added_by = typed_contacts_as.person
     and a.business_id <> all ((select platform.person_business_ids_with(typed_contacts_as.person, 'customer.view'))::uuid[])
$$;

-- As 20261223213200, for the caller.
create or replace function jobs.my_typed_contacts()
returns table (business_id uuid, job_id uuid, name text, email text)
language sql stable as $$
  select t.business_id, t.job_id, t.name, t.email from jobs.typed_contacts_as(auth.uid()) t
$$;

-- The job's customer id as this person may see it: all zeros on a job they added (the same id on two
-- jobs, or one from before, would tell).
create function jobs.customer_id_seen_as(job jobs.jobs, person uuid) returns uuid
language sql stable set search_path = '' as $$
  select case when platform.need_person(person) is null then null
              when exists (select 1 from jobs.typed_contacts_as(person) t
                            where t.business_id = job.business_id and t.job_id = job.id)
              then '00000000-0000-0000-0000-000000000000'::uuid else job.customer_id end
$$;

-- As 20261223213200, for the caller. No `set`, so its caller's query inlines it.
create or replace function jobs.customer_id_seen(job jobs.jobs) returns uuid
language sql stable as $$
  select jobs.customer_id_seen_as(job, auth.uid())
$$;

-- The job's contact as this person may see it: {name, phone, email}, as typed on a job they added,
-- else as saved. Null when the customer is gone. Whether they may see a contact at all is asked
-- before (jobs.sees_customer_as).
create function jobs.contact_seen_as(job jobs.jobs, person uuid) returns jsonb
language sql stable set search_path = '' as $$
  select case when platform.need_person(person) is null then null
              when t.job_id is not null
              then jsonb_build_object('name', t.name, 'phone', c.saved -> 'phone', 'email', t.email)
              else c.saved || jsonb_build_object(
                     'email', customers.email_of(job.business_id, job.customer_id)) end
    from (select customers.contact_by_id(job.business_id, job.customer_id) as saved) c
    left join jobs.typed_contacts_as(person) t on t.business_id = job.business_id and t.job_id = job.id
   where c.saved is not null
$$;

-- As 20261223213200, for the caller. No `set`, so its caller's query inlines it.
create or replace function jobs.contact_seen(job jobs.jobs) returns jsonb
language sql stable as $$
  select jobs.contact_seen_as(job, auth.uid())
$$;

-- Door of jobs for dispatch: the name and phone of a job this person holds. Takes the place of
-- jobs.held_contact, which only accept called.
create function jobs.held_contact_as(business uuid, job uuid, person uuid) returns jsonb
language sql stable set search_path = '' as $$
  select platform.need_person(held_contact_as.person);
  select jobs.contact_seen_as(j, held_contact_as.person) - 'email' from jobs.jobs j
   where j.business_id = held_contact_as.business and j.id = held_contact_as.job and j.deleted_at is null
     and j.tech_id = held_contact_as.person
$$;

-- The job as this person may see it, for the answer of a write.
create function jobs.job_answer_as(saved jobs.jobs, person uuid) returns jsonb
language sql stable set search_path = '' as $$
  select platform.need_person(job_answer_as.person);
  select jsonb_build_object('id', saved.id, 'business_id', saved.business_id,
    'number', saved.number,
    'customer_id', jobs.customer_id_seen_as(saved, person), 'job_type_id', saved.job_type_id, 'status', saved.status,
    'tech_id', saved.tech_id, 'address', case when seen.customer then saved.address else '' end,
    'scheduled_at', saved.scheduled_at,
    'duration_minutes', saved.duration_minutes,
    'urgent', saved.urgent, 'quoted_price_cents', saved.quoted_price_cents,
    'lead_source', saved.lead_source,
    'notes', case when seen.customer then saved.notes end,
    'custom_fields', case when seen.customer then saved.custom_fields else '{}' end,
    'created_at', saved.created_at,
    'stuck', saved.status = 'on_the_way' and saved.status_changed_at < now() - interval '60 minutes')
    from (select jobs.sees_customer_as(saved, person,
                                       platform.person_business_ids_with(person, 'customer.view')) as customer) seen
$$;

-- As 20261223213200, for the caller. No `set`, so its caller's query inlines it.
create or replace function jobs.job_answer(saved jobs.jobs) returns jsonb
language sql stable as $$
  select jobs.job_answer_as(saved, auth.uid())
$$;

-- Accept ----------------------------------------------------------------------------------------

-- First wins (F2): one UPDATE that only matches while the job is still in one of from_statuses.
-- Callers hold the row lock from dispatch_view, so the status they saw is still the status. The answer
-- is the job as `person` may see it.
create function jobs.give_to_as(job uuid, tech uuid, from_statuses text[], person uuid) returns jsonb
language sql set search_path = '' as $$
  select platform.need_person(give_to_as.person);
  update jobs.jobs j set status = 'accepted', tech_id = give_to_as.tech, accepted_at = now()
   where j.id = give_to_as.job and j.deleted_at is null and j.status = any (give_to_as.from_statuses)
  returning jobs.job_answer_as(j, give_to_as.person);
$$;

-- As 20261214002000, answered for the caller.
create or replace function jobs.give_to(job uuid, tech uuid, from_statuses text[]) returns jsonb
language sql set search_path = '' as $$
  select jobs.give_to_as(give_to.job, give_to.tech, give_to.from_statuses, auth.uid())
$$;

-- This person's own offer row, locked after its job (the order every dispatch change keeps). Empty when
-- there is no live job or offer.
create function dispatch.offer_as(business uuid, job uuid, person uuid) returns dispatch.job_offers
language plpgsql set search_path = '' as $$
declare
  mine dispatch.job_offers;
begin
  perform platform.need_person(offer_as.person);
  if jobs.dispatch_view(offer_as.business, offer_as.job) is null then
    return mine;
  end if;
  select * into mine from dispatch.job_offers o
   where o.job_id = offer_as.job and o.business_id = offer_as.business and o.tech_id = offer_as.person
     for update;
  return mine;
end
$$;

-- As 20261214002000: the caller's own offer. Raises unless they may accept in the business.
create or replace function dispatch.my_offer(business uuid, job uuid) returns dispatch.job_offers
language plpgsql set search_path = '' as $$
begin
  if not platform.can(my_offer.business, 'job.accept') then
    raise exception 'only someone who accepts jobs has offers'
      using errcode = 'insufficient_privilege';
  end if;
  return dispatch.offer_as(my_offer.business, my_offer.job, auth.uid());
end
$$;

-- The core of accept: takes the job for a person with an offer. Answers {outcome}: accepted {job,
-- customer} | taken | not_found. Checks no permission: its door does. Granted to no one.
create function dispatch.accept_offer_as(business uuid, job uuid, person uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
  mine dispatch.job_offers;
  given jsonb;
begin
  mine := dispatch.offer_as(accept_offer_as.business, accept_offer_as.job, accept_offer_as.person);
  if mine.id is null or mine.answer in ('declined', 'canceled', 'handed_back') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if mine.answer = 'accepted' then
    select jobs.job_answer_as(j, accept_offer_as.person) into given from jobs.jobs j
     where j.id = accept_offer_as.job and j.tech_id = accept_offer_as.person and j.deleted_at is null
       and j.status in ('accepted', 'on_the_way', 'arrived');
    if given is null then
      return jsonb_build_object('outcome', 'not_found');
    end if;
  elsif mine.answer is null then
    perform dispatch.lock_tech_time(accept_offer_as.business, accept_offer_as.person);
    perform platform.act_as(accept_offer_as.person);
    given := jobs.give_to_as(accept_offer_as.job, accept_offer_as.person, array['offered'], accept_offer_as.person);
  end if;
  if given is null then
    update dispatch.job_offers o set answer = 'taken', answered_at = now()
     where o.id = mine.id and o.answer is null;
    perform platform.stop_acting();
    return jsonb_build_object('outcome', 'taken');
  end if;

  if mine.answer is null then
    update dispatch.job_offers o
       set answer = case when o.id = mine.id then 'accepted' else 'taken' end, answered_at = now()
     where o.job_id = accept_offer_as.job and o.answer is null;
    perform messaging.notify_job_taken(accept_offer_as.business, accept_offer_as.job, accept_offer_as.person);
    perform platform.stop_acting();
  end if;
  return jsonb_build_object('outcome', 'accepted', 'job', given,
    'customer', jobs.held_contact_as(accept_offer_as.business, accept_offer_as.job, accept_offer_as.person));
end
$$;

-- As 20261223213200, for a caller who may accept jobs here.
create or replace function dispatch.accept_offer(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not platform.can(accept_offer.business, 'job.accept') then
    raise exception 'only someone who accepts jobs has offers'
      using errcode = 'insufficient_privilege';
  end if;
  return dispatch.accept_offer_as(accept_offer.business, accept_offer.job, auth.uid());
end
$$;

drop function jobs.held_contact(uuid, uuid);

-- Status ----------------------------------------------------------------------------------------

-- The core of status: this person's own job, or any job when they see every job. Answers {outcome}:
-- moved {job} | not_found | illegal. Checks no action: its door does. Granted to no one.
create function jobs.move_status_as(
  business uuid, job uuid, person uuid, to_status text, lat double precision, lng double precision,
  accuracy_m double precision
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  current jobs.jobs;
begin
  perform platform.need_person(move_status_as.person);
  if move_status_as.to_status is null or move_status_as.to_status not in ('on_the_way', 'arrived') then
    raise exception 'a job moves here only to on_the_way or arrived, not %', move_status_as.to_status
      using errcode = 'invalid_parameter_value';
  end if;
  select * into current from jobs.jobs j
   where j.id = move_status_as.job and j.business_id = move_status_as.business and j.deleted_at is null
     and (j.tech_id is not distinct from move_status_as.person
          or (select platform.person_can(move_status_as.person, move_status_as.business, 'job.view_all')))
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status = move_status_as.to_status then
    return jsonb_build_object('outcome', 'moved', 'job', jobs.job_answer_as(current, move_status_as.person));
  end if;
  if not jobs.is_legal_move(current.status, move_status_as.to_status) then
    return jsonb_build_object('outcome', 'illegal');
  end if;

  perform platform.act_as(move_status_as.person);
  perform set_config('jobs.event_point', case when move_status_as.lat is not null then
    jsonb_build_object('lat', move_status_as.lat, 'lng', move_status_as.lng,
                       'accuracy_m', move_status_as.accuracy_m)::text else '' end, true);
  update jobs.jobs j set status = move_status_as.to_status where j.id = move_status_as.job
    returning * into current;
  perform set_config('jobs.event_point', '', true);
  perform platform.stop_acting();
  return jsonb_build_object('outcome', 'moved', 'job', jobs.job_answer_as(current, move_status_as.person));
end
$$;

-- As 20261224060000, for a caller who may move jobs here.
create or replace function jobs.move_status(
  business uuid, job uuid, to_status text, lat double precision, lng double precision,
  accuracy_m double precision
) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not platform.can(move_status.business, 'job.update_status') then
    raise exception 'only someone who moves jobs can move one'
      using errcode = 'insufficient_privilege';
  end if;
  return jobs.move_status_as(move_status.business, move_status.job, auth.uid(), move_status.to_status,
                             move_status.lat, move_status.lng, move_status.accuracy_m);
end
$$;

-- Hand back -------------------------------------------------------------------------------------

-- The core of hand back: gives back a job this person holds, before arriving, with a reason. Lock
-- order: job row (dispatch_view) -> job (take_back) -> offers, like every dispatch change. Answers
-- {outcome}: handed_back | illegal (arrived, done or canceled) | not_found (no such job, or this
-- person does not hold it). Checks no permission: its door does. Granted to no one.
create function dispatch.hand_back_as(business uuid, job uuid, person uuid, reason text) returns jsonb
language plpgsql set search_path = '' as $$
declare
  current jsonb;
  was text;
begin
  perform platform.need_person(hand_back_as.person);
  if hand_back_as.reason is null or char_length(btrim(hand_back_as.reason)) not between 1 and 300 then
    raise exception 'a hand-back needs a reason of 1 to 300 characters'
      using errcode = 'invalid_parameter_value';
  end if;
  current := jobs.dispatch_view(hand_back_as.business, hand_back_as.job);
  if current is null or (current ->> 'tech_id') is distinct from hand_back_as.person::text then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  perform platform.act_as(hand_back_as.person);
  was := jobs.take_back(hand_back_as.job, hand_back_as.person, array['accepted', 'on_the_way']);
  if was is null then
    perform platform.stop_acting();
    return jsonb_build_object('outcome', 'illegal');
  end if;

  insert into dispatch.hand_backs (business_id, job_id, tech_id, reason, from_status)
  values (hand_back_as.business, hand_back_as.job, hand_back_as.person, btrim(hand_back_as.reason), was);
  update dispatch.job_offers o set answer = 'handed_back', answered_at = now()
   where o.job_id = hand_back_as.job and o.tech_id = hand_back_as.person and o.answer = 'accepted';
  perform messaging.notify_hand_back(hand_back_as.business, hand_back_as.job, hand_back_as.person);
  perform platform.stop_acting();
  return jsonb_build_object('outcome', 'handed_back');
end
$$;

-- As 20261215102500, for a caller who may accept jobs here.
create or replace function dispatch.hand_back(business uuid, job uuid, reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not platform.can(hand_back.business, 'job.accept') then
    raise exception 'only someone who accepts jobs can give one back'
      using errcode = 'insufficient_privilege';
  end if;
  return dispatch.hand_back_as(hand_back.business, hand_back.job, auth.uid(), hand_back.reason);
end
$$;

-- Close -----------------------------------------------------------------------------------------

-- Checks a close and locks the job row (first, as every writer of a job does): this person's own job,
-- or any job when they see every job (8.6). Customer canceled once the job is given to someone.
-- Answers {outcome}: ok {tech_id} | not_found | illegal. Checks no action: the doors do.
create function jobs.close_check_as(business uuid, job uuid, person uuid, result text) returns jsonb
language plpgsql set search_path = '' as $$
declare
  current jobs.jobs;
begin
  perform platform.need_person(close_check_as.person);
  if close_check_as.result is null or close_check_as.result not in ('done', 'customer_canceled') then
    raise exception 'a close is done or customer_canceled, not %', close_check_as.result
      using errcode = 'invalid_parameter_value';
  end if;
  select * into current from jobs.jobs j
   where j.id = close_check_as.job and j.business_id = close_check_as.business and j.deleted_at is null
     and (j.tech_id is not distinct from close_check_as.person
          or (select platform.person_can(close_check_as.person, close_check_as.business, 'job.view_all')))
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if (close_check_as.result = 'done'
      and not jobs.can_close_done(current.status,
                                  platform.person_can(close_check_as.person, close_check_as.business, 'job.view_all')))
     or (close_check_as.result = 'customer_canceled'
         and current.status not in ('accepted', 'on_the_way', 'arrived')) then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object('outcome', 'ok', 'tech_id', current.tech_id);
end
$$;

-- The core of the step before a close: what the split needs, with the job locked. Answers {outcome}:
-- ready {tech_id, tech_percent, business_percent, job_percent, job_type_percent} | not_found |
-- illegal. Checks no action: its door does. Granted to no one.
create function jobs.close_view_as(business uuid, job uuid, person uuid, result text) returns jsonb
language plpgsql set search_path = '' as $$
declare
  checked jsonb := jobs.close_check_as(close_view_as.business, close_view_as.job, close_view_as.person,
                                       close_view_as.result);
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  -- close_check_as locked the row, so these are the percents the close will use.
  return (select jsonb_build_object('outcome', 'ready', 'tech_id', checked -> 'tech_id',
                                    'job_percent', j.job_percent,
                                    'job_type_percent',
                                    jobs.job_type_percent(j.business_id, j.job_type_id))
            from jobs.jobs j where j.id = close_view_as.job)
         || identity.split_percents(close_view_as.business, (checked ->> 'tech_id')::uuid);
end
$$;

-- As 20261220190000, for a caller who may close jobs here.
create or replace function jobs.close_view(business uuid, job uuid, result text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not platform.can(close_view.business, 'job.close') then
    raise exception 'only someone who closes jobs can close one'
      using errcode = 'insufficient_privilege';
  end if;
  return jobs.close_view_as(close_view.business, close_view.job, auth.uid(), close_view.result);
end
$$;

-- Only close_view and close_job called it; both cores ask jobs.close_check_as.
drop function jobs.close_check(uuid, uuid, text);

-- The core of close: saves the result, money, part lines and the ledger move. Answers {outcome}: closed
-- {job, close} | not_found | illegal. Checks no action: its door does. Granted to no one.
create function jobs.close_job_as(
  business uuid, job uuid, person uuid, result text, money jsonb, cancel_reason text
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  checked jsonb := jobs.close_check_as(close_job_as.business, close_job_as.job, close_job_as.person, close_job_as.result);
  saved jobs.jobs;
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  perform platform.act_as(close_job_as.person);
  if close_job_as.result = 'done' then
    if close_job_as.money is null or close_job_as.cancel_reason is not null then
      raise exception 'done needs money and no cancel reason' using errcode = 'invalid_parameter_value';
    end if;
    -- No exception handler may wrap this update: an error must end the transaction, or the flag
    -- would stay on after it.
    perform pg_catalog.set_config('jobs.closing_early', close_job_as.job::text, true);
    update jobs.jobs j set status = 'done',
           amount_cents = (close_job_as.money ->> 'amount_cents')::bigint,
           payment_method = close_job_as.money ->> 'payment_method',
           paid_to = close_job_as.money ->> 'paid_to',
           tech_percent = (close_job_as.money ->> 'tech_percent')::smallint,
           tech_share_cents = (close_job_as.money ->> 'tech_share_cents')::bigint,
           business_share_cents = (close_job_as.money ->> 'business_share_cents')::bigint,
           closed_at = now(), closed_by = close_job_as.person
     where j.id = close_job_as.job
    returning * into saved;
    perform pg_catalog.set_config('jobs.closing_early', '', true);
    insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by)
    select close_job_as.business, close_job_as.job, line, btrim(p ->> 'name'), (p ->> 'quantity')::smallint,
           (p ->> 'cost_cents')::bigint, p ->> 'paid_by'
      from jsonb_array_elements(coalesce(close_job_as.money -> 'parts', '[]')) with ordinality as e(p, line);
    -- The move must match the shares: whoever holds the money owes the other side its share.
    if (close_job_as.money ->> 'balance_change_cents')::bigint is distinct from
       (case saved.paid_to when 'tech' then 0 - saved.business_share_cents
                           else saved.tech_share_cents end) then
      raise exception 'the ledger move does not match the shares and who was paid'
        using errcode = 'invalid_parameter_value';
    end if;
    perform ledger.record_job_close(close_job_as.business, saved.tech_id, close_job_as.job,
                                    (close_job_as.money ->> 'balance_change_cents')::bigint);
    perform messaging.notify_job_closed(close_job_as.business, close_job_as.job, close_job_as.person);
  else
    if close_job_as.money is not null or close_job_as.cancel_reason is null then
      raise exception 'a canceled job needs a reason and has no money'
        using errcode = 'invalid_parameter_value';
    end if;
    update jobs.jobs j set status = 'canceled', cancel_reason = btrim(close_job_as.cancel_reason),
           closed_at = now(), closed_by = close_job_as.person
     where j.id = close_job_as.job
    returning * into saved;
  end if;
  perform platform.stop_acting();
  return jsonb_build_object('outcome', 'closed', 'job', jobs.job_answer_as(saved, close_job_as.person),
                            'close', jobs.close_answer(saved));
end
$$;

-- As 20261223227000, but the flag is now set by jobs.close_job_as.
create or replace function jobs.guard_closing_early() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('jobs.closing_early', true), '') <> ''
     and current_user <> (select r.rolname from pg_catalog.pg_proc p
                            join pg_catalog.pg_roles r on r.oid = p.proowner
                           where p.oid = 'jobs.close_job_as(uuid,uuid,uuid,text,jsonb,text)'::pg_catalog.regprocedure) then
    raise exception 'jobs.closing_early is set only by jobs.close_job_as'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end
$$;

-- As 20261223227000, for a caller who may close jobs here.
create or replace function jobs.close_job(business uuid, job uuid, result text, money jsonb, cancel_reason text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not platform.can(close_job.business, 'job.close') then
    raise exception 'only someone who closes jobs can close one'
      using errcode = 'insufficient_privilege';
  end if;
  return jobs.close_job_as(close_job.business, close_job.job, auth.uid(), close_job.result, close_job.money,
                           close_job.cancel_reason);
end
$$;

-- The cores and helpers are granted to no one: only the doors (as their owner) run them.
revoke execute on function
  platform.need_person(uuid), platform.act_as(uuid), platform.stop_acting(), platform.acting_user_id(), platform.person_business_ids_with(uuid, text),
  jobs.sees_customer_as(jobs.jobs, uuid, uuid[]), jobs.typed_contacts_as(uuid),
  jobs.customer_id_seen_as(jobs.jobs, uuid), jobs.contact_seen_as(jobs.jobs, uuid),
  jobs.held_contact_as(uuid, uuid, uuid), jobs.job_answer_as(jobs.jobs, uuid),
  jobs.give_to_as(uuid, uuid, text[], uuid), dispatch.offer_as(uuid, uuid, uuid),
  dispatch.accept_offer_as(uuid, uuid, uuid),
  jobs.move_status_as(uuid, uuid, uuid, text, double precision, double precision, double precision),
  dispatch.hand_back_as(uuid, uuid, uuid, text), jobs.close_check_as(uuid, uuid, uuid, text),
  jobs.close_view_as(uuid, uuid, uuid, text),
  jobs.close_job_as(uuid, uuid, uuid, text, jsonb, text)
  from public, anon, authenticated, jovi_api, service_role;
