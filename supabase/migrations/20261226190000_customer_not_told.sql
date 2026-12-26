-- The customer got no message that somebody is on the way (B686): the job says so, so a person can
-- text or call. Spec: agent-os/specs/2026-12-26-0012-customer-not-told

-- One row per move on the way that had a try with no message, or was told. told_at: a try got through,
-- so the move is not untold, also when the same event comes again and fails. No role reads it: only
-- definer functions.
create table messaging.untold_moves (
  -- id: the audit log names each row by it.
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id) on delete restrict,
  job_id uuid not null,
  -- The move: its jobs.job_events row.
  event_id uuid not null,
  told_at timestamptz,
  created_at timestamptz not null default now(),
  constraint untold_moves_one unique (business_id, event_id),
  foreign key (business_id, job_id) references jobs.jobs (business_id, id)
);
create index untold_moves_business_job on messaging.untold_moves (business_id, job_id);

create trigger audit after insert or update or delete on messaging.untold_moves
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('messaging.untold_moves', 'id', false),
  ('messaging.untold_moves', 'business_id', false),
  ('messaging.untold_moves', 'job_id', false),
  ('messaging.untold_moves', 'event_id', false),
  ('messaging.untold_moves', 'told_at', false),
  ('messaging.untold_moves', 'created_at', false);

alter table messaging.untold_moves enable row level security;
revoke all on messaging.untold_moves from public, anon, authenticated, service_role, jovi_api;

-- Door of messaging: saves once that this move had no message. Writes nothing when the event is not
-- this job's move on the way. A move already told stays told. Granted to no one.
create function messaging.mark_untold(business uuid, job uuid, event uuid) returns void
language sql security definer set search_path = '' as $$
  insert into messaging.untold_moves (business_id, job_id, event_id)
  select mark_untold.business, mark_untold.job, mark_untold.event
   where jobs.on_the_way_job(mark_untold.business, mark_untold.job, mark_untold.event) is not null
  on conflict (business_id, event_id) do nothing;
$$;

-- With no caller (the JobMovedOnTheWay listener), after each try: told false marks the move untold,
-- told true saves it as told, mark or not. An event that is not this job's move writes nothing.
create function messaging.settle_on_the_way(business uuid, job uuid, event uuid, told boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'only the listener settles an on the way message'
      using errcode = 'insufficient_privilege';
  end if;
  if settle_on_the_way.told then
    insert into messaging.untold_moves as u (business_id, job_id, event_id, told_at)
    select settle_on_the_way.business, settle_on_the_way.job, settle_on_the_way.event, now()
     where jobs.on_the_way_job(settle_on_the_way.business, settle_on_the_way.job,
                               settle_on_the_way.event) is not null
    on conflict (business_id, event_id) do update set told_at = excluded.told_at
     where u.told_at is null;
  else
    perform messaging.mark_untold(settle_on_the_way.business, settle_on_the_way.job,
                                  settle_on_the_way.event);
  end if;
end
$$;

-- Door of messaging: true when this move had no message and none got through later. Granted to no one:
-- only jobs.customer_not_told calls it.
create function messaging.is_untold(business uuid, job uuid, event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from messaging.untold_moves u
                  where u.business_id = is_untold.business and u.job_id = is_untold.job
                    and u.event_id = is_untold.event and u.told_at is null)
$$;

-- As 20261219091000, and marks the move untold at once when no email can go, by the same facts the
-- listener sends from. That part may never stop a move: the listener marks it again.
create or replace function jobs.queue_on_the_way() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  facts jsonb;
begin
  insert into platform.outbox (business_id, name, payload, occurred_at)
  values (new.business_id, 'JobMovedOnTheWay',
          jsonb_build_object('jobId', new.job_id, 'eventId', new.id), new.occurred_at);
  begin
    facts := messaging.on_the_way_email(new.business_id, new.job_id, new.id);
    if facts ->> 'reason' = 'no_email' or (facts ->> 'outcome' = 'send'
         and ((facts ->> 'suppressed')::boolean or facts ->> 'address' is null)) then
      perform messaging.mark_untold(new.business_id, new.job_id, new.id);
    end if;
  exception when others then
    -- The code only: an error's words can hold personal data.
    raise warning 'the untold mark of event % was not saved: %', new.id, sqlstate;
  end;
  return null;
end
$$;

-- True while the job is on the way and its newest move had no message. Who may know is asked by the
-- callers. Granted to no one.
create function jobs.customer_not_told(saved jobs.jobs) returns boolean
language sql stable set search_path = '' as $$
  select saved.status = 'on_the_way' and coalesce(
    (select messaging.is_untold(e.business_id, e.job_id, e.id) from jobs.job_events e
      where e.business_id = saved.business_id and e.job_id = saved.id
      order by e.seq desc limit 1), false)
$$;

-- Default privileges revoke only from public: name every role.
revoke execute on function messaging.mark_untold(uuid, uuid, uuid),
  messaging.settle_on_the_way(uuid, uuid, uuid, boolean), messaging.is_untold(uuid, uuid, uuid),
  jobs.customer_not_told(jobs.jobs)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function messaging.settle_on_the_way(uuid, uuid, uuid, boolean) to jovi_api;

-- As 20261226030000, plus customer_not_told.
create or replace function jobs.work_view(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  mine jobs.jobs;
  kind jsonb;
  contact jsonb;
begin
  if not platform.can(work_view.business, 'job.update_status') then
    raise exception 'only someone who works jobs reads a work view'
      using errcode = 'insufficient_privilege';
  end if;
  select * into mine from jobs.jobs j
   where j.id = work_view.job and j.business_id = work_view.business and j.deleted_at is null
     and j.tech_id = auth.uid() and j.status in ('accepted', 'on_the_way', 'arrived');
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select jsonb_build_object('name', t.name, 'icon', t.icon) into kind from jobs.job_types t
   where t.business_id = mine.business_id and t.id = mine.job_type_id;
  contact := jobs.contact_seen(mine);
  -- An erased customer (B59) or a lost job type: nothing to work from, not a broken answer.
  if kind is null or contact is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if mine.created_by is distinct from auth.uid() then
    contact := contact || '{"email": null}';
  end if;
  return jsonb_build_object('outcome', 'found', 'job', jobs.job_answer(mine), 'job_type', kind,
    'custom_field_list', jobs.custom_field_list(mine),
    'is_own_note', jobs.is_own_note(mine),
    -- Hidden on a job they added: "no email" would tell whether the business knew the customer (B435).
    'customer_not_told', jobs.customer_not_told(mine)
      and not exists (select 1 from jobs.my_typed_contacts() t
                       where t.business_id = mine.business_id and t.job_id = mine.id),
    'customer', contact);
end
$$;

-- As 20261222200000, plus customer_not_told: only with the customer's contact.
create or replace function jobs.job_detail(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved jobs.jobs;
  contact jsonb;
  given_back jsonb;
begin
  if not platform.can(job_detail.business, 'job.view_all') then
    raise exception 'only someone who sees every job reads its detail'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from jobs.jobs j
   where j.id = job_detail.job and j.business_id = job_detail.business and j.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if platform.can(saved.business_id, 'customer.view') then
    contact := customers.contact_by_id(saved.business_id, saved.customer_id);
  end if;
  if saved.status in ('new', 'offered') then
    given_back := dispatch.last_hand_back(saved.business_id, saved.id);
    if given_back is not null and not exists (
         select 1 from jobs.job_events e
          where e.business_id = saved.business_id and e.job_id = saved.id
            and e.occurred_at > (given_back ->> 'at')::timestamptz
            and e.to_status not in ('new', 'offered')) then
      given_back := jsonb_build_object(
        'tech_name', identity.member_name(saved.business_id, (given_back ->> 'tech_id')::uuid),
        'reason', given_back -> 'reason', 'at', given_back -> 'at');
    else
      given_back := null;
    end if;
  end if;
  return jsonb_build_object('outcome', 'found', 'job', jsonb_build_object(
    'id', saved.id, 'business_id', saved.business_id, 'number', saved.number,
    'status', saved.status, 'urgent', saved.urgent, 'scheduled_at', saved.scheduled_at,
    'created_at', saved.created_at, 'lead_source', saved.lead_source,
    'job_type_id', saved.job_type_id, 'duration_minutes', saved.duration_minutes,
    'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon,
                                           'price_min_cents', t.price_min_cents,
                                           'price_max_cents', t.price_max_cents,
                                           'duration_minutes', t.duration_minutes)
                   from jobs.job_types t
                  where t.business_id = saved.business_id and t.id = saved.job_type_id),
    'tech_id', saved.tech_id, 'quoted_price_cents', saved.quoted_price_cents,
    'job_percent', case when platform.can(saved.business_id, 'team.manage')
                        then saved.job_percent end,
    'tech_name', case when saved.tech_id is not null
                      then identity.member_name(saved.business_id, saved.tech_id) end,
    'customer', case when contact is not null
                     then contact || jsonb_build_object('id', saved.customer_id,
                                                   'address', saved.address, 'notes', saved.notes)
                     end,
    'custom_field_list', case when contact is not null then jobs.custom_field_list(saved)
                              else '[]'::jsonb end,
    'open_offers', case when saved.status = 'offered' then (
                     select coalesce(jsonb_agg(jsonb_build_object(
                              'tech_id', o.tech_id, 'tech_name', o.tech_name, 'sent_at', o.sent_at)
                              order by o.sent_at, o.tech_name, o.tech_id), '[]')
                       from (select x.tech_id, x.sent_at,
                                    identity.member_name(saved.business_id, x.tech_id) as tech_name
                               from dispatch.open_offers_of(saved.business_id, saved.id) x) o)
                   else '[]'::jsonb end,
    'declined_tech_ids', case when saved.status in ('new', 'offered') then (
                           select coalesce(jsonb_agg(d.tech_id order by d.tech_id), '[]')
                             from dispatch.declined_offers_of(saved.business_id, saved.id) d)
                         else '[]'::jsonb end,
    'given_back', coalesce(given_back, 'null'::jsonb),
    'customer_not_told', contact is not null and jobs.customer_not_told(saved),
    'timeline', (select coalesce(jsonb_agg(jsonb_build_object(
                   'from_status', e.from_status, 'to_status', e.to_status,
                   'by_name', case when e.user_id is not null
                                   then identity.member_name(e.business_id, e.user_id) end,
                   'at', e.occurred_at) order by e.occurred_at, e.id), '[]')
                   from jobs.job_events e
                  where e.business_id = saved.business_id and e.job_id = saved.id)));
end
$$;
