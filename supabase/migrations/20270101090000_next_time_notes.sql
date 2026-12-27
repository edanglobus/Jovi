-- B866: a note for next time. Who closed a job done leaves what the next visit needs ("Side gate
-- sticks"); whoever goes to that customer at that address next reads it. The customer never does.
-- Spec: agent-os/specs/2026-12-27-1425-note-for-next-time

set local lock_timeout = '5s';

create table jobs.next_time_notes (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id) on delete restrict,
  -- The visit it was written on: gives the customer and the address, so neither is copied here.
  job_id uuid not null,
  -- Wiped with the row's delete: a wrong or unkind note must not stay, nor an erased customer's.
  body text check (length(btrim(body)) between 1 and 300),
  written_by uuid not null references identity.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (business_id, job_id),
  foreign key (business_id, job_id) references jobs.jobs (business_id, id) on delete restrict,
  check ((body is null) = (deleted_at is not null))
);
create index next_time_notes_written_by on jobs.next_time_notes (written_by);

-- No policy and no grant: only the definer functions below read it.
alter table jobs.next_time_notes enable row level security;
revoke all on jobs.next_time_notes from public, anon, authenticated, service_role;

create trigger set_updated_at before update on jobs.next_time_notes
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on jobs.next_time_notes
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.next_time_notes', 'id', false),
  ('jobs.next_time_notes', 'business_id', false),
  ('jobs.next_time_notes', 'job_id', false),
  ('jobs.next_time_notes', 'body', true),
  ('jobs.next_time_notes', 'written_by', false),
  ('jobs.next_time_notes', 'created_at', false),
  ('jobs.next_time_notes', 'updated_at', false),
  ('jobs.next_time_notes', 'deleted_at', false);

-- Case and spaces don't make another address. Anything else does: no note is better than a wrong one.
create function jobs.same_address_key(address text) returns text
language sql immutable set search_path = '' as $$
  select lower(btrim(regexp_replace(same_address_key.address, '\s+', ' ', 'g')))
$$;

-- In the close's transaction, by the person who just closed the job done. One note per job.
create function jobs.leave_next_time_note(business uuid, job uuid, body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not platform.can(leave_next_time_note.business, 'job.close')
     or not exists (select 1 from jobs.jobs j
                     where j.business_id = leave_next_time_note.business
                       and j.id = leave_next_time_note.job and j.deleted_at is null
                       and j.status = 'done' and j.closed_by = auth.uid()) then
    raise exception 'only who closed the job done leaves a note on it'
      using errcode = 'insufficient_privilege';
  end if;
  -- A copy's hidden customer has no next job here and no erase of ours: the note would only stay.
  if jobs.is_copy(leave_next_time_note.business, leave_next_time_note.job) then
    return;
  end if;
  insert into jobs.next_time_notes (business_id, job_id, body, written_by)
  values (leave_next_time_note.business, leave_next_time_note.job,
          btrim(leave_next_time_note.body), auth.uid());
end
$$;

-- The notes the caller may read, each with the open job it is for: jobs of the same customer at the
-- same address. For the tech on the job, and for who sees every job and the customers. On a job the
-- caller added as a tech only their own notes: another's would tell that the business already knew
-- this customer (B435). Rights are asked once, not for each past job. Granted to no one.
create function jobs.next_time_notes_for(business uuid, job uuid)
returns table (id uuid, body text, written_by uuid, closed_at timestamptz)
language sql stable set search_path = '' as $$
  select n.id, n.body, n.written_by, seen.closed_at
    from jobs.jobs mine
    join jobs.jobs seen on seen.business_id = mine.business_id
                       and seen.customer_id = mine.customer_id and seen.id <> mine.id
    join jobs.next_time_notes n on n.business_id = seen.business_id and n.job_id = seen.id
   where mine.business_id = next_time_notes_for.business and mine.id = next_time_notes_for.job
     and mine.deleted_at is null and mine.status not in ('done', 'canceled')
     and seen.deleted_at is null and n.deleted_at is null
     and jobs.same_address_key(seen.address) = jobs.same_address_key(mine.address)
     and ((mine.tech_id = auth.uid() and mine.status in ('accepted', 'on_the_way', 'arrived')
           and (select platform.can(next_time_notes_for.business, 'job.update_status'))
           and (n.written_by = auth.uid()
                or not exists (select 1 from jobs.tech_adds a
                                where a.business_id = mine.business_id and a.job_id = mine.id
                                  and a.added_by = auth.uid())))
          or ((select platform.can(next_time_notes_for.business, 'job.view_all'))
              and (select platform.can(next_time_notes_for.business, 'customer.view'))))
$$;

-- The newest one, as the job's page shows it, or null.
create function jobs.next_time_note(business uuid, job uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'id', n.id, 'text', n.body, 'at', n.closed_at,
           'by_name', identity.member_name(next_time_note.business, n.written_by),
           'is_mine', n.written_by = auth.uid())
    from jobs.next_time_notes_for(next_time_note.business, next_time_note.job) n
   order by n.closed_at desc, n.id desc
   limit 1
$$;

-- Takes the note away from the open job's page: who wrote it, or who sees every job and the
-- customers. True when it is gone, also on a second try by them; false: not theirs to remove.
create function jobs.remove_next_time_note(business uuid, note uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from jobs.next_time_notes n
    where n.business_id = remove_next_time_note.business and n.id = remove_next_time_note.note
      and n.business_id = any (platform.my_business_ids())
      and (n.written_by = auth.uid()
           or (platform.can(n.business_id, 'job.view_all')
               and platform.can(n.business_id, 'customer.view')))
    for update;
  if not found then
    return false;
  end if;
  update jobs.next_time_notes n set body = null, deleted_at = now()
   where n.id = remove_next_time_note.note and n.deleted_at is null;
  return true;
end
$$;

revoke execute on function jobs.same_address_key(text), jobs.leave_next_time_note(uuid, uuid, text),
    jobs.next_time_notes_for(uuid, uuid), jobs.next_time_note(uuid, uuid),
    jobs.remove_next_time_note(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function jobs.leave_next_time_note(uuid, uuid, text), jobs.next_time_note(uuid, uuid),
    jobs.remove_next_time_note(uuid, uuid) to jovi_api;

-- As 20261230170000, plus the notes for next time.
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

  delete from jobs.job_places p
   using jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and p.business_id = j.business_id
     and p.job_id = j.id;
end
$$;
