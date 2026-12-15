-- B69: a tech asks the owner to fix a done job's amount (8.6: tech "no (asks for a fix)"). The
-- ask changes no money; it is answered when the owner corrects that job after it.
-- Spec: agent-os/specs/2026-12-15-1025-ask-amount-fix

create table ledger.fix_requests (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  job_id uuid not null,
  tech_id uuid not null references identity.users (id),
  reason text not null check (reason in ('wrong_price', 'parts_missing', 'not_my_job')),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- Set by the trigger below when the owner's correction of the job lands.
  answered_at timestamptz,
  answered_entry_id uuid references ledger.entries (id),
  foreign key (business_id, job_id) references jobs.jobs (business_id, id),
  check ((answered_at is null) = (answered_entry_id is null))
);
-- One open ask per tech per job.
create unique index fix_requests_one_open on ledger.fix_requests (business_id, job_id, tech_id)
  where answered_at is null and deleted_at is null;
-- The page read: newest first within a business.
create index fix_requests_page on ledger.fix_requests (business_id, created_at desc, id desc)
  where deleted_at is null;
-- Foreign keys, so a delete or check on the parent row does not scan this table.
create index fix_requests_business on ledger.fix_requests (business_id);
create index fix_requests_tech on ledger.fix_requests (tech_id);
create index fix_requests_answered_entry on ledger.fix_requests (answered_entry_id)
  where answered_entry_id is not null;

create trigger set_updated_at before update on ledger.fix_requests
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on ledger.fix_requests
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('ledger.fix_requests', 'id', false),
  ('ledger.fix_requests', 'business_id', false),
  ('ledger.fix_requests', 'job_id', false),
  ('ledger.fix_requests', 'tech_id', false),
  ('ledger.fix_requests', 'reason', false),
  -- Free text: it may name the customer (ADR 0011).
  ('ledger.fix_requests', 'note', true),
  ('ledger.fix_requests', 'created_at', false),
  ('ledger.fix_requests', 'updated_at', false),
  ('ledger.fix_requests', 'deleted_at', false),
  ('ledger.fix_requests', 'answered_at', false),
  ('ledger.fix_requests', 'answered_entry_id', false);

-- Only the API reads and writes it, through the functions below (like identity.invites).
alter table ledger.fix_requests enable row level security;

-- Answered: a correction entry of the job answers that tech's open asks. A correction to the same
-- amount writes no entry, so its asks stay open.
create function ledger.answer_fix_requests() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update ledger.fix_requests f
     set answered_at = now(), answered_entry_id = new.id
   where f.business_id = new.business_id and f.job_id = new.job_id and f.tech_id = new.tech_id
     and f.answered_at is null and f.deleted_at is null;
  return null;
end
$$;
create trigger answer_fix_requests after insert on ledger.entries
  for each row when (new.kind = 'correction')
  execute function ledger.answer_fix_requests();

-- One ask as the API answers it, with the job number, type name and tech name.
create function ledger.fix_request_answer(f ledger.fix_requests) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', f.id, 'business_id', f.business_id, 'job_id', f.job_id,
    'job_number', (select j.number from jobs.jobs j where j.id = f.job_id),
    'job_type_name', jobs.type_name(f.business_id, f.job_id),
    'tech_id', f.tech_id,
    'tech_name', (select u.name from identity.users u where u.id = f.tech_id and u.deleted_at is null),
    'reason', f.reason, 'note', f.note, 'created_at', f.created_at, 'answered_at', f.answered_at)
$$;

-- The caller's own job, locked, with the same answers as the API: ok | not_found | illegal (not
-- done). Needs balance.view_own.
create function ledger.own_done_job(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(own_done_job.business, 'balance.view_own') then
    raise exception 'only someone who sees their balance can ask about a line'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = own_done_job.job and j.business_id = own_done_job.business
     and j.deleted_at is null and j.tech_id = auth.uid()
     for share;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status <> 'done' then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object('outcome', 'ok');
end
$$;

-- The tech's line for one done job of theirs. Answers {outcome}: ok {line} | not_found | illegal.
-- owner_name: first member (by join) who may change amounts after close and has a name.
create function ledger.job_line(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  checked jsonb := ledger.own_done_job(job_line.business, job_line.job);
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  return (select jsonb_build_object('outcome', 'ok', 'line', jsonb_build_object(
            'job_id', j.id, 'job_number', j.number,
            'business_name', (select b.name from identity.businesses b where b.id = j.business_id),
            'job_type_name', jobs.type_name(j.business_id, j.id),
            'amount_cents', j.amount_cents, 'tech_percent', j.tech_percent,
            'line_cents', coalesce((select sum(e.cents)::bigint from ledger.entries e
                                     where e.job_id = j.id and e.tech_id = j.tech_id
                                       and e.kind in ('job', 'correction')), 0),
            'owner_name', (select u.name from identity.memberships m
                             join identity.users u on u.id = m.user_id and u.deleted_at is null
                             join identity.role_permissions rp
                               on rp.business_id = m.business_id and rp.role_id = m.role_id
                              and rp.deleted_at is null
                            where m.business_id = j.business_id and m.active and m.deleted_at is null
                              and rp.permission_key = 'job.change_amount_after_close'
                              and u.name is not null
                            order by m.created_at, m.id limit 1),
            'open_fix_request', (select ledger.fix_request_answer(f) from ledger.fix_requests f
                                  where f.business_id = j.business_id and f.job_id = j.id
                                    and f.tech_id = j.tech_id and f.answered_at is null
                                    and f.deleted_at is null)))
            from jobs.jobs j where j.id = job_line.job);
end
$$;

-- Writes the tech's ask. Answers {outcome}: asked {fix_request} | fix_already_asked | not_found |
-- illegal. A settled job (B70) can be asked about like any done job.
create function ledger.ask_fix(business uuid, job uuid, reason text, note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  checked jsonb := ledger.own_done_job(ask_fix.business, ask_fix.job);
  saved ledger.fix_requests;
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  insert into ledger.fix_requests (business_id, job_id, tech_id, reason, note)
  values (ask_fix.business, ask_fix.job, auth.uid(), ask_fix.reason, ask_fix.note)
  on conflict (business_id, job_id, tech_id) where answered_at is null and deleted_at is null
  do nothing
  returning * into saved;
  if saved.id is null then
    return jsonb_build_object('outcome', 'fix_already_asked');
  end if;
  return jsonb_build_object('outcome', 'asked', 'fix_request', ledger.fix_request_answer(saved));
end
$$;

-- One page of asks, newest first, before (before_at, before_id) when given. state: open | all.
-- balance.view_all sees every tech's, else only the caller's. Answers {outcome}: ok {fix_requests}.
create function ledger.fix_requests_page(business uuid, state text, before_at timestamptz,
                                         before_id uuid, max_rows integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  sees_all boolean := platform.can(fix_requests_page.business, 'balance.view_all');
begin
  if not platform.can(fix_requests_page.business, 'balance.view_own') then
    raise exception 'only someone who sees balances can read asks'
      using errcode = 'insufficient_privilege';
  end if;
  -- A cursor is both halves or none; half of one would compare against null and drop rows.
  if (fix_requests_page.before_at is null) <> (fix_requests_page.before_id is null) then
    raise exception 'before_at and before_id go together' using errcode = 'invalid_parameter_value';
  end if;
  return jsonb_build_object('outcome', 'ok', 'fix_requests', coalesce((
    select jsonb_agg(ledger.fix_request_answer(p) order by p.created_at desc, p.id desc)
      from (select f.* from ledger.fix_requests f
             where f.business_id = fix_requests_page.business and f.deleted_at is null
               and (sees_all or f.tech_id = auth.uid())
               and (fix_requests_page.state = 'all' or f.answered_at is null)
               and (fix_requests_page.before_at is null
                    or (f.created_at, f.id) < (fix_requests_page.before_at, fix_requests_page.before_id))
             order by f.created_at desc, f.id desc
             -- The API asks for its page size (at most 100) plus one, to know if more follow.
             limit least(greatest(fix_requests_page.max_rows, 1), 101)) p), '[]'));
end
$$;

revoke execute on function ledger.answer_fix_requests(),
  ledger.fix_request_answer(ledger.fix_requests), ledger.own_done_job(uuid, uuid),
  ledger.job_line(uuid, uuid), ledger.ask_fix(uuid, uuid, text, text),
  ledger.fix_requests_page(uuid, text, timestamptz, uuid, integer)
  from public, anon, authenticated, service_role;
grant execute on function ledger.job_line(uuid, uuid), ledger.ask_fix(uuid, uuid, text, text),
  ledger.fix_requests_page(uuid, text, timestamptz, uuid, integer)
  to jovi_api;
