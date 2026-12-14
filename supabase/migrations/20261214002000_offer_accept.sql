-- Offer and accept (F2, B13): send a job to techs, the tech's redacted view, first-wins accept,
-- decline and direct assign. Spec: agent-os/specs/2026-12-14-0020-offer-accept

create schema dispatch;
grant usage on schema dispatch to authenticated, service_role, jovi_api;
alter default privileges in schema dispatch revoke execute on functions from public;

-- Who the job was given to (by accept or direct assign) and when.
alter table jobs.jobs add column tech_id uuid references identity.users (id),
  add column accepted_at timestamptz;
alter table jobs.jobs add constraint jobs_business_id_id unique (business_id, id);
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.jobs', 'tech_id', false),
  ('jobs.jobs', 'accepted_at', false);

-- 8.6: a tech sees a job given to them while it is active, in a business they are still active
-- in. After close the 24-hour rule (B25) decides; until then a closed job is hidden.
create policy jobs_read_given on jobs.jobs for select to authenticated
  using (deleted_at is null and tech_id = (select auth.uid())
         and status in ('accepted', 'on_the_way', 'arrived')
         and business_id = any ((select platform.my_business_ids())::uuid[]));

create or replace function jobs.job_answer(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'business_id', saved.business_id,
    'customer_id', saved.customer_id, 'job_type_id', saved.job_type_id, 'status', saved.status,
    'tech_id', saved.tech_id, 'address', saved.address, 'scheduled_at', saved.scheduled_at,
    'urgent', saved.urgent, 'quoted_price_cents', saved.quoted_price_cents,
    'lead_source', saved.lead_source, 'notes', saved.notes, 'custom_fields', saved.custom_fields,
    'created_at', saved.created_at)
$$;

create table dispatch.job_offers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  job_id uuid not null,
  tech_id uuid not null references identity.users (id),
  sent_by uuid not null references identity.users (id),
  sent_at timestamptz not null default now(),
  -- Null while open. taken = someone else accepted first, or the job was assigned.
  answer text check (answer in ('accepted', 'declined', 'taken')),
  answered_at timestamptz,
  foreign key (business_id, job_id) references jobs.jobs (business_id, id),
  -- One offer per tech per job: sending again never pushes twice.
  unique (job_id, tech_id),
  check ((answer is null) = (answered_at is null))
);
create index job_offers_tech_open on dispatch.job_offers (tech_id) where answer is null;

create trigger audit after insert or update or delete on dispatch.job_offers
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('dispatch.job_offers', 'id', false),
  ('dispatch.job_offers', 'business_id', false),
  ('dispatch.job_offers', 'job_id', false),
  ('dispatch.job_offers', 'tech_id', false),
  ('dispatch.job_offers', 'sent_by', false),
  ('dispatch.job_offers', 'sent_at', false),
  ('dispatch.job_offers', 'answer', false),
  ('dispatch.job_offers', 'answered_at', false);

alter table dispatch.job_offers enable row level security;
grant select on dispatch.job_offers to authenticated;
grant select, insert, update, delete on dispatch.job_offers to service_role;
-- A tech reads their own offers where they are active; whoever assigns reads the business's.
create policy job_offers_read on dispatch.job_offers for select to authenticated
  using ((tech_id = (select auth.uid())
          and business_id = any ((select platform.my_business_ids())::uuid[]))
         or (select platform.can(business_id, 'job.assign')));

-- Doors for dispatch (a module reads only its own tables). Granted to no one: only the dispatch
-- definer functions below call them.

-- Active people in the business whose role holds job.accept.
create function identity.accepter_ids(business uuid) returns uuid[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(m.user_id order by m.user_id), '{}')
    from identity.memberships m
    join identity.businesses b on b.id = m.business_id and b.deleted_at is null
    join identity.roles r on r.business_id = m.business_id and r.id = m.role_id and r.deleted_at is null
    join identity.users u on u.id = m.user_id and u.deleted_at is null
    join identity.role_permissions rp
      on rp.business_id = m.business_id and rp.role_id = m.role_id and rp.deleted_at is null
         and rp.permission_key = 'job.accept'
   where m.business_id = accepter_ids.business and m.active and m.deleted_at is null
$$;

-- The customer as the winning tech sees them: name and phone only.
create function customers.contact_by_id(business uuid, customer uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('name', c.name, 'phone', c.phone) from customers.customers c
   where c.id = contact_by_id.customer and c.business_id = contact_by_id.business
     and c.deleted_at is null
$$;

-- What dispatch may know about a live job of the business: its status and the offer's safe
-- fields. Null when there is no such job. Locks the job row: every dispatch change locks the job
-- first and its offers after, so two calls on one job never wait on each other in a circle.
create function jobs.dispatch_view(business uuid, job uuid) returns jsonb
language sql set search_path = '' as $$
  select jsonb_build_object('status', j.status, 'tech_id', j.tech_id, 'urgent', j.urgent,
    'scheduled_at', j.scheduled_at, 'job_type', jsonb_build_object('name', t.name, 'icon', t.icon))
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
   where j.id = dispatch_view.job and j.business_id = dispatch_view.business
     and j.deleted_at is null
     for update of j
$$;

-- new -> offered. Answers the job.
create function jobs.mark_offered(job uuid) returns jsonb
language sql set search_path = '' as $$
  update jobs.jobs j set status = 'offered' where j.id = mark_offered.job and j.status = 'new';
  select jobs.job_answer(j) from jobs.jobs j where j.id = mark_offered.job;
$$;

-- First wins (F2): one UPDATE that only matches while the job is still in one of from_statuses.
-- Callers hold the row lock from dispatch_view, so the status they saw is still the status.
create function jobs.give_to(job uuid, tech uuid, from_statuses text[]) returns jsonb
language sql set search_path = '' as $$
  update jobs.jobs j set status = 'accepted', tech_id = give_to.tech, accepted_at = now()
   where j.id = give_to.job and j.deleted_at is null and j.status = any (give_to.from_statuses)
  returning jobs.job_answer(j);
$$;

revoke execute on function identity.accepter_ids(uuid), customers.contact_by_id(uuid, uuid),
  jobs.dispatch_view(uuid, uuid), jobs.mark_offered(uuid), jobs.give_to(uuid, uuid, text[])
  from public, anon, authenticated, service_role;

-- Offers of a job, as the owner sees them.
create function dispatch.offers_of(job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('tech_id', o.tech_id, 'sent_at', o.sent_at,
                                               'state', coalesce(o.answer, 'open'))
                            order by o.sent_at, o.tech_id), '[]')
    from dispatch.job_offers o where o.job_id = offers_of.job
$$;

-- Sends a new or offered job to techs (null = everyone who can accept, except the sender).
-- Needs job.assign. Answers {outcome}: sent {job, offers} | not_found | not_open |
-- bad_techs {tech_ids} (not active people who can accept; nothing is sent) | no_techs (all, but
-- no one else can accept).
create function dispatch.send_offers(business uuid, job uuid, techs uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  accepters uuid[];
  targets uuid[];
  bad jsonb;
begin
  if not platform.can(send_offers.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can send offers'
      using errcode = 'insufficient_privilege';
  end if;
  current := jobs.dispatch_view(send_offers.business, send_offers.job);
  if current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current ->> 'status' not in ('new', 'offered') then
    return jsonb_build_object('outcome', 'not_open');
  end if;

  accepters := identity.accepter_ids(send_offers.business);
  if techs is null then
    targets := array(select t from unnest(accepters) t where t <> auth.uid());
  else
    select jsonb_agg(t order by n) into bad
      from unnest(techs) with ordinality u(t, n) where not (t = any (accepters));
    if bad is not null then
      return jsonb_build_object('outcome', 'bad_techs', 'tech_ids', bad);
    end if;
    targets := array(select distinct t from unnest(techs) t);
  end if;
  if cardinality(targets) = 0 then
    return jsonb_build_object('outcome', 'no_techs');
  end if;

  insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by)
    select send_offers.business, send_offers.job, t, auth.uid() from unnest(targets) t
    on conflict (job_id, tech_id) do nothing;
  return jsonb_build_object('outcome', 'sent', 'job', jobs.mark_offered(send_offers.job),
    'offers', dispatch.offers_of(send_offers.job));
end
$$;

-- Gives a new or offered job straight to one person who can accept (the caller too: "I'll take
-- it"). Needs job.assign. Answers {outcome}: assigned {job} | not_found | not_open | bad_tech.
-- The person's own open offer turns accepted, every other open offer taken.
create function dispatch.assign_job(business uuid, job uuid, tech uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  given jsonb;
begin
  if not platform.can(assign_job.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can assign one'
      using errcode = 'insufficient_privilege';
  end if;
  current := jobs.dispatch_view(assign_job.business, assign_job.job);
  if current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current ->> 'status' not in ('new', 'offered') then
    return jsonb_build_object('outcome', 'not_open');
  end if;
  if not (assign_job.tech = any (identity.accepter_ids(assign_job.business))) then
    return jsonb_build_object('outcome', 'bad_tech');
  end if;
  given := jobs.give_to(assign_job.job, assign_job.tech, array['new', 'offered']);
  update dispatch.job_offers o
     set answer = case when o.tech_id = assign_job.tech then 'accepted' else 'taken' end,
         answered_at = now()
   where o.job_id = assign_job.job and o.answer is null;
  return jsonb_build_object('outcome', 'assigned', 'job', given);
end
$$;

-- The caller's own offer row, locked after its job (the order every dispatch change keeps).
-- Raises unless they may accept in the business. Empty when there is no live job or offer.
create function dispatch.my_offer(business uuid, job uuid) returns dispatch.job_offers
language plpgsql set search_path = '' as $$
declare
  mine dispatch.job_offers;
begin
  if not platform.can(my_offer.business, 'job.accept') then
    raise exception 'only someone who accepts jobs has offers'
      using errcode = 'insufficient_privilege';
  end if;
  if jobs.dispatch_view(my_offer.business, my_offer.job) is null then
    return mine;
  end if;
  select * into mine from dispatch.job_offers o
   where o.job_id = my_offer.job and o.business_id = my_offer.business and o.tech_id = auth.uid()
     for update;
  return mine;
end
$$;

-- The caller's offer before accepting (F2): job type, urgency, time and state. Never the
-- address, notes, custom fields or customer. Answers {outcome}: found {offer} | not_found.
create function dispatch.offer_view(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mine dispatch.job_offers;
  current jsonb;
begin
  if not platform.can(offer_view.business, 'job.accept') then
    raise exception 'only someone who accepts jobs has offers'
      using errcode = 'insufficient_privilege';
  end if;
  select * into mine from dispatch.job_offers o
   where o.job_id = offer_view.job and o.business_id = offer_view.business and o.tech_id = auth.uid();
  current := jobs.dispatch_view(offer_view.business, offer_view.job);
  if mine.id is null or current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found', 'offer', jsonb_build_object(
    'job_id', mine.job_id, 'business_id', mine.business_id, 'job_type', current -> 'job_type',
    'urgent', current -> 'urgent', 'scheduled_at', current -> 'scheduled_at',
    'sent_at', mine.sent_at, 'state', coalesce(mine.answer, 'open')));
end
$$;

-- Accepts the caller's offer; the first to accept wins. Needs job.accept. Answers {outcome}:
-- accepted {job, customer: name and phone} | taken | not_found (no offer, or declined).
-- Accepting again after winning answers the same while the job is active (8.6: customer details
-- only on the tech's own active job; B25 adds the 24 hours after close).
create function dispatch.accept_offer(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mine dispatch.job_offers;
  given jsonb;
begin
  mine := dispatch.my_offer(accept_offer.business, accept_offer.job);
  if mine.id is null or mine.answer = 'declined' then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if mine.answer = 'accepted' then
    select jobs.job_answer(j) into given from jobs.jobs j
     where j.id = accept_offer.job and j.tech_id = auth.uid() and j.deleted_at is null
       and j.status in ('accepted', 'on_the_way', 'arrived');
    if given is null then
      return jsonb_build_object('outcome', 'not_found');
    end if;
  elsif mine.answer is null then
    given := jobs.give_to(accept_offer.job, auth.uid(), array['offered']);
  end if;
  if given is null then
    update dispatch.job_offers o set answer = 'taken', answered_at = now()
     where o.id = mine.id and o.answer is null;
    return jsonb_build_object('outcome', 'taken');
  end if;

  if mine.answer is null then
    update dispatch.job_offers o
       set answer = case when o.id = mine.id then 'accepted' else 'taken' end, answered_at = now()
     where o.job_id = accept_offer.job and o.answer is null;
  end if;
  return jsonb_build_object('outcome', 'accepted', 'job', given,
    'customer', customers.contact_by_id(accept_offer.business, (given ->> 'customer_id')::uuid));
end
$$;

-- "Can't". Needs job.accept. Answers {outcome}: declined | answered | not_found.
create function dispatch.decline_offer(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mine dispatch.job_offers;
begin
  mine := dispatch.my_offer(decline_offer.business, decline_offer.job);
  if mine.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if mine.answer is not null then
    return jsonb_build_object('outcome', 'answered');
  end if;
  update dispatch.job_offers o set answer = 'declined', answered_at = now() where o.id = mine.id;
  return jsonb_build_object('outcome', 'declined');
end
$$;

revoke execute on function dispatch.offers_of(uuid), dispatch.my_offer(uuid, uuid),
  dispatch.send_offers(uuid, uuid, uuid[]), dispatch.assign_job(uuid, uuid, uuid),
  dispatch.offer_view(uuid, uuid), dispatch.accept_offer(uuid, uuid),
  dispatch.decline_offer(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function dispatch.send_offers(uuid, uuid, uuid[]),
  dispatch.assign_job(uuid, uuid, uuid), dispatch.offer_view(uuid, uuid),
  dispatch.accept_offer(uuid, uuid), dispatch.decline_offer(uuid, uuid)
  to jovi_api;
