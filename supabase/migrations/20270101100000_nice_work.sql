-- B867: "Nice work". Who sees every job thanks the tech of a done one, in one press or in own words;
-- the tech reads it on Today until they say they got it. Every hundredth job is named.
-- Spec: agent-os/specs/2026-12-27-1520-nice-work

set local lock_timeout = '5s';

create table jobs.thanks (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id) on delete restrict,
  job_id uuid not null,
  from_user uuid not null references identity.users (id) on delete restrict,
  to_user uuid not null references identity.users (id) on delete restrict,
  -- Null: one press, "Nice work". Wiped with the row's delete.
  body text check (length(btrim(body)) between 1 and 300),
  -- 100, 200... when it was that job of the tech here, as the sender saw it.
  jobs_done integer check (jobs_done > 0),
  seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (business_id, job_id),
  foreign key (business_id, job_id) references jobs.jobs (business_id, id) on delete restrict,
  check (from_user <> to_user),
  check (deleted_at is null or body is null)
);
create index thanks_from_user on jobs.thanks (from_user);
create index thanks_to_user on jobs.thanks (to_user);
-- Read with each open of Today.
create index thanks_not_seen on jobs.thanks (to_user, created_at desc, id desc)
  where seen_at is null and deleted_at is null;

-- No policy and no grant: only the definer functions below read it.
alter table jobs.thanks enable row level security;
revoke all on jobs.thanks from public, anon, authenticated, service_role;

create trigger set_updated_at before update on jobs.thanks
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on jobs.thanks
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.thanks', 'id', false),
  ('jobs.thanks', 'business_id', false),
  ('jobs.thanks', 'job_id', false),
  ('jobs.thanks', 'from_user', false),
  ('jobs.thanks', 'to_user', false),
  ('jobs.thanks', 'body', true),
  ('jobs.thanks', 'jobs_done', false),
  ('jobs.thanks', 'seen_at', false),
  ('jobs.thanks', 'created_at', false),
  ('jobs.thanks', 'updated_at', false),
  ('jobs.thanks', 'deleted_at', false);

-- 100, 200... when the job was that done job of its tech in this business, else null.
create function jobs.round_job_count(done jobs.jobs) returns integer
language sql stable set search_path = '' as $$
  select case when count(*) > 0 and count(*) % 100 = 0 then count(*)::int end
    from jobs.jobs j
   where j.business_id = done.business_id and j.tech_id = done.tech_id and j.status = 'done'
     and j.deleted_at is null and (j.closed_at, j.id) <= (done.closed_at, done.id)
$$;

-- Done by somebody else who still works here. A copy's hidden customer has no erase of ours, so no
-- words about that visit are kept; an erased customer has none any more.
create function jobs.may_thank(done jobs.jobs) returns boolean
language sql stable set search_path = '' as $$
  select platform.can(done.business_id, 'job.view_all')
     and done.deleted_at is null and done.status = 'done' and done.tech_id <> auth.uid()
     and done.address is distinct from 'erased'
     and not jobs.is_copy(done.business_id, done.id)
     and platform.person_can(done.tech_id, done.business_id, 'job.update_status')
$$;

-- The owner's side of one job: what was sent, or whether something can be. Null: neither.
create function jobs.job_thanks(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  done jobs.jobs;
  given jobs.thanks;
begin
  if not platform.can(job_thanks.business, 'job.view_all') then
    return null;
  end if;
  select * into done from jobs.jobs j
   where j.business_id = job_thanks.business and j.id = job_thanks.job and j.deleted_at is null
     and j.status = 'done';
  if not found then
    return null;
  end if;
  select * into given from jobs.thanks t
   where t.business_id = done.business_id and t.job_id = done.id;
  if found then
    -- Erased: it was sent once, so nothing more can be.
    return case when given.deleted_at is null then jsonb_build_object(
      'jobs_done', given.jobs_done,
      'sent', jsonb_build_object(
        'text', given.body, 'at', given.created_at, 'seen_at', given.seen_at,
        'by_name', identity.member_name(given.business_id, given.from_user),
        'is_mine', given.from_user = auth.uid())) end;
  end if;
  if done.tech_id is null or not jobs.may_thank(done) then
    return null;
  end if;
  return jsonb_build_object('jobs_done', jobs.round_job_count(done), 'sent', null);
end
$$;

-- For a write about these people: an erase or a removal of either is finished first, or waits.
create function identity.lock_members(business uuid, people uuid[]) returns void
language sql security definer set search_path = '' as $$
  select 1 from identity.memberships m
   where m.business_id = lock_members.business and m.user_id = any (lock_members.people)
     and m.deleted_at is null
   order by m.id for share
$$;
revoke execute on function identity.lock_members(uuid, uuid[])
  from public, anon, authenticated, service_role, jovi_api;

-- 'sent', also when the same one was sent before; 'not_found', 'not_thankable' or 'already_thanked'.
create function jobs.give_thanks(business uuid, job uuid, body text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  done jobs.jobs;
  words text := nullif(btrim(give_thanks.body), '');
  tech uuid;
begin
  if not platform.can(give_thanks.business, 'job.view_all') then
    return 'not_found';
  end if;
  -- Both people's memberships, then the job: an erase of either, or of the customer, is all done or waits.
  select j.tech_id into tech from jobs.jobs j
   where j.business_id = give_thanks.business and j.id = give_thanks.job;
  perform identity.lock_members(give_thanks.business, array[auth.uid(), tech]);
  select * into done from jobs.jobs j
   where j.business_id = give_thanks.business and j.id = give_thanks.job and j.deleted_at is null
     for share;
  if not found then
    return 'not_found';
  end if;
  if done.tech_id is null or done.tech_id is distinct from tech or not jobs.may_thank(done) then
    return 'not_thankable';
  end if;
  insert into jobs.thanks (business_id, job_id, from_user, to_user, body, jobs_done)
  values (done.business_id, done.id, auth.uid(), done.tech_id, words, jobs.round_job_count(done))
  on conflict (business_id, job_id) do nothing;
  if found or exists (select 1 from jobs.thanks t
                       where t.business_id = done.business_id and t.job_id = done.id
                         and t.deleted_at is null and t.from_user = auth.uid()
                         and t.body is not distinct from words) then
    return 'sent';
  end if;
  return 'already_thanked';
end
$$;

-- What the caller has not said "Got it" to, newest first, where they still work. The job by its type
-- and number: its customer is hidden from the tech since the close.
create function jobs.my_thanks() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', t.id, 'text', t.body, 'at', t.created_at, 'jobs_done', t.jobs_done,
           'by_name', identity.member_name(t.business_id, t.from_user),
           'job_number', j.number, 'job_type_name', jobs.type_name(t.business_id, t.job_id))
           order by t.created_at desc, t.id desc), '[]')
    from (select * from jobs.thanks n
           where n.to_user = auth.uid() and n.seen_at is null and n.deleted_at is null
             and n.business_id = any ((select platform.my_business_ids())::uuid[])
           order by n.created_at desc, n.id desc
           limit 20) t
    join jobs.jobs j on j.business_id = t.business_id and j.id = t.job_id
$$;

-- "Got it". True when it is seen, also on a second try; false: not the caller's.
create function jobs.thanks_seen(thanks uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from jobs.thanks t
    where t.id = thanks_seen.thanks and t.to_user = auth.uid() and t.deleted_at is null
      and t.business_id = any (platform.my_business_ids())
    for update;
  if not found then
    return false;
  end if;
  update jobs.thanks t set seen_at = now()
   where t.id = thanks_seen.thanks and t.seen_at is null;
  return true;
end
$$;

revoke execute on function jobs.round_job_count(jobs.jobs), jobs.may_thank(jobs.jobs),
    jobs.job_thanks(uuid, uuid), jobs.give_thanks(uuid, uuid, text), jobs.my_thanks(),
    jobs.thanks_seen(uuid)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function jobs.job_thanks(uuid, uuid), jobs.give_thanks(uuid, uuid, text),
    jobs.my_thanks(), jobs.thanks_seen(uuid) to jovi_api;

-- As 20261219230100, plus the thanks to and from the person. Still answers how many points it cleared.
create or replace function jobs.erase_member_points(business uuid, person uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  cleared integer;
begin
  update jobs.job_events e set lat = null, lng = null, accuracy_m = null
   where e.business_id = erase_member_points.business and e.user_id = erase_member_points.person
     and e.lat is not null;
  get diagnostics cleared = row_count;
  -- After the points, as in jobs.erase_customer_details.
  update jobs.thanks t set body = null, deleted_at = now()
   where t.business_id = erase_member_points.business
     and erase_member_points.person in (t.from_user, t.to_user) and t.deleted_at is null;
  return cleared;
end
$$;

-- As 20270101090000, plus the thanks.
create or replace function jobs.erase_customer_details(business uuid, customer uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- No exception handler may wrap this update: an error must end the transaction, or the mark
  -- would stay open after it.
  perform platform.open_mark('jobs.erasing', null);
  update jobs.jobs j
     set address = 'erased', notes = null, custom_fields = '{}', cancel_reason = null
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and (j.address, j.notes, j.custom_fields, j.cancel_reason)
         is distinct from ('erased', null, '{}'::jsonb, null);
  -- Every estimate, also one with nothing to clear: only a write waits for jobs.claim_estimate_email,
  -- which may be saving the hash right now.
  update jobs.estimates e
     set note = null, emailed_inbox = null
    from jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and e.business_id = j.business_id
     and e.job_id = j.id;
  update jobs.estimate_lines l
     set text = 'erased'
    from jobs.estimates e
    join jobs.jobs j on j.business_id = e.business_id and j.id = e.job_id
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and l.business_id = e.business_id
     and l.estimate_id = e.id
     and l.text <> 'erased';
  perform platform.close_mark('jobs.erasing');

  update jobs.tech_adds a
     set customer_name = null, customer_address = null, customer_email = null
    from jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and a.business_id = j.business_id
     and a.job_id = j.id
     and num_nonnulls(a.customer_name, a.customer_address, a.customer_email) > 0;

  update jobs.job_events e
     set lat = null, lng = null, accuracy_m = null
    from jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and e.business_id = j.business_id
     and e.job_id = j.id
     and e.lat is not null;  -- a check keeps accuracy_m null without a point

  update jobs.next_time_notes n
     set body = null, deleted_at = now()
    from jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and n.business_id = j.business_id
     and n.job_id = j.id
     and n.deleted_at is null;

  update jobs.thanks t
     set body = null, deleted_at = now()
    from jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and t.business_id = j.business_id
     and t.job_id = j.id
     and t.deleted_at is null;

  delete from jobs.job_places p
   using jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and p.business_id = j.business_id
     and p.job_id = j.id;
end
$$;
