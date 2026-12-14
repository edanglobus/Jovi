-- Weekly settlement (F5, B18): "Close week" settles a tech's unsettled entries, resets the balance
-- and locks their jobs; old settlements are read-only. Spec: agent-os/specs/2026-12-14-0700-settlement

-- A closed period with one tech: the amount paid is the sum of the entries it took (from the
-- tech's side: positive, the business paid the tech). Never edited or deleted.
create table ledger.settlements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  tech_id uuid not null references identity.users (id),
  amount_cents bigint not null,
  entry_count integer not null check (entry_count > 0),
  -- Null when no person wrote it (the database owner).
  closed_by uuid references identity.users (id),
  closed_at timestamptz not null default now(),
  unique (business_id, id)
);
create index settlements_business_tech on ledger.settlements (business_id, tech_id, closed_at);

alter table ledger.entries add constraint entries_business_id unique (business_id, id);

-- The entries a settlement took. An entry settles once.
create table ledger.settlement_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  settlement_id uuid not null,
  entry_id uuid not null,
  foreign key (business_id, settlement_id) references ledger.settlements (business_id, id),
  -- The entry is of the same business as the settlement.
  foreign key (business_id, entry_id) references ledger.entries (business_id, id),
  constraint settlement_entries_once unique (entry_id)
);
create index settlement_entries_settlement on ledger.settlement_entries (settlement_id);

create function ledger.refuse_settlement_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% is read-only: % is not allowed', tg_table_name, tg_op;
end
$$;
create trigger refuse_update_delete before update or delete on ledger.settlements
  for each row execute function ledger.refuse_settlement_change();
create trigger refuse_truncate before truncate on ledger.settlements
  for each statement execute function ledger.refuse_settlement_change();
create trigger refuse_update_delete before update or delete on ledger.settlement_entries
  for each row execute function ledger.refuse_settlement_change();
create trigger refuse_truncate before truncate on ledger.settlement_entries
  for each statement execute function ledger.refuse_settlement_change();

create trigger audit after insert or update or delete on ledger.settlements
  for each row execute function audit.capture_change();
create trigger audit after insert or update or delete on ledger.settlement_entries
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('ledger.settlements', 'id', false),
  ('ledger.settlements', 'business_id', false),
  ('ledger.settlements', 'tech_id', false),
  ('ledger.settlements', 'amount_cents', false),
  ('ledger.settlements', 'entry_count', false),
  ('ledger.settlements', 'closed_by', false),
  ('ledger.settlements', 'closed_at', false),
  ('ledger.settlement_entries', 'id', false),
  ('ledger.settlement_entries', 'business_id', false),
  ('ledger.settlement_entries', 'settlement_id', false),
  ('ledger.settlement_entries', 'entry_id', false);

alter table ledger.settlements enable row level security;
alter table ledger.settlement_entries enable row level security;
grant select on ledger.settlements, ledger.settlement_entries to authenticated, service_role;
-- 8.6 Balances and settlements: the owner sees every tech's, a tech only their own.
create policy settlements_read on ledger.settlements for select to authenticated
  using ((select platform.can(business_id, 'balance.view_all'))
         or (tech_id = (select auth.uid())
             and business_id = any ((select platform.my_business_ids())::uuid[])));
create policy settlement_entries_read on ledger.settlement_entries for select to authenticated
  using (exists (select 1 from ledger.settlements s
                  where s.id = settlement_entries.settlement_id
                    and s.business_id = settlement_entries.business_id));

-- Balances and lines count only unsettled entries now (glossary "Balance": since the last
-- settlement). Same functions as 20261214060000 with that filter; a settled tech stays in the
-- owner's list at 0.
create or replace function ledger.balances(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(balances.business, 'balance.view_own') then
    raise exception 'only someone who sees balances can read them'
      using errcode = 'insufficient_privilege';
  end if;
  if platform.can(balances.business, 'balance.view_all') then
    return coalesce((
      select jsonb_agg(jsonb_build_object('tech_id', t.tech_id, 'balance_cents', t.cents)
                       order by t.tech_id)
        from (select e.tech_id,
                     coalesce(sum(e.cents) filter (where not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id)), 0)::bigint as cents
                from ledger.entries e
               where e.business_id = balances.business
               group by e.tech_id) t), '[]');
  end if;
  return jsonb_build_array(jsonb_build_object(
    'tech_id', auth.uid(),
    'balance_cents', coalesce((select sum(e.cents)::bigint from ledger.entries e
                                where e.business_id = balances.business
                                  and e.tech_id = auth.uid() and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id)), 0)));
end
$$;

create or replace function ledger.entries_page(business uuid, tech uuid, before_at timestamptz,
                                               before_id uuid, max_rows integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(entries_page.business, 'balance.view_own') then
    raise exception 'only someone who sees balances can read lines'
      using errcode = 'insufficient_privilege';
  end if;
  if entries_page.tech is distinct from auth.uid()
     and not platform.can(entries_page.business, 'balance.view_all') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'ok', 'entries', coalesce((
    select jsonb_agg(ledger.entry_answer(p) order by p.created_at desc, p.id desc)
      from (select e.* from ledger.entries e
             where e.business_id = entries_page.business and e.tech_id = entries_page.tech
               and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id)
               and (entries_page.before_at is null
                    or (e.created_at, e.id) < (entries_page.before_at, entries_page.before_id))
             order by e.created_at desc, e.id desc
             -- The API asks for its page size (at most 100) plus one, to know if more follow.
             limit least(greatest(entries_page.max_rows, 1), 101)) p), '[]'));
end
$$;

-- One entry in the contract's shape (snake case).
create function ledger.entry_answer(e ledger.entries) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'tech_id', e.tech_id, 'job_id', e.job_id, 'kind', e.kind,
                            'cents', e.cents, 'created_by', e.created_by, 'created_at', e.created_at)
$$;

create function ledger.settlement_answer(s ledger.settlements) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'business_id', s.business_id, 'tech_id', s.tech_id,
                            'amount_cents', s.amount_cents, 'entry_count', s.entry_count,
                            'closed_at', s.closed_at, 'closed_by', s.closed_by)
$$;

-- Serializes "Close week" and corrections of one tech's jobs, so a correction can't slip in
-- while their week closes (and leave a settled job changed). Held to the end of the transaction.
create function ledger.lock_tech_week(business uuid, tech uuid) returns void
language sql security definer set search_path = '' as $$
  select pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('ledger.settlement:' || lock_tech_week.business || ':'
                                || lock_tech_week.tech, 0))
$$;

-- "Close week" for one tech: settles every entry of theirs no settlement holds yet. Needs
-- settlement.manage. Two at once for one tech wait on the lock; the second finds nothing new.
-- Answers {outcome}: closed {settlement} | nothing_to_settle.
create function ledger.close_settlement(business uuid, tech uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved ledger.settlements;
  taken uuid[];
  total bigint;
begin
  if not platform.can(close_settlement.business, 'settlement.manage') then
    raise exception 'only someone who manages settlements can close a week'
      using errcode = 'insufficient_privilege';
  end if;
  perform ledger.lock_tech_week(close_settlement.business, close_settlement.tech);
  -- One read: the ids and the sum come from the same rows.
  select array_agg(e.id), sum(e.cents)::bigint into taken, total
    from ledger.entries e
   where e.business_id = close_settlement.business and e.tech_id = close_settlement.tech
     and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id);
  if taken is null then
    return jsonb_build_object('outcome', 'nothing_to_settle');
  end if;
  insert into ledger.settlements (business_id, tech_id, amount_cents, entry_count, closed_by)
  values (close_settlement.business, close_settlement.tech, total, cardinality(taken), auth.uid())
  returning * into saved;
  insert into ledger.settlement_entries (business_id, settlement_id, entry_id)
    select close_settlement.business, saved.id, t from unnest(taken) t;
  return jsonb_build_object('outcome', 'closed', 'settlement', ledger.settlement_answer(saved));
end
$$;

-- Settlements of a tech, newest first, before (before_at, before_id) when given. Answers
-- {outcome}: ok {settlements} | not_found (another tech's without balance.view_all).
create function ledger.settlements_page(business uuid, tech uuid, before_at timestamptz,
                                        before_id uuid, max_rows integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(settlements_page.business, 'balance.view_own') then
    raise exception 'only someone who sees balances can read settlements'
      using errcode = 'insufficient_privilege';
  end if;
  if settlements_page.tech is distinct from auth.uid()
     and not platform.can(settlements_page.business, 'balance.view_all') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'ok', 'settlements', coalesce((
    select jsonb_agg(ledger.settlement_answer(p) order by p.closed_at desc, p.id desc)
      from (select s.* from ledger.settlements s
             where s.business_id = settlements_page.business and s.tech_id = settlements_page.tech
               and (settlements_page.before_at is null
                    or (s.closed_at, s.id) < (settlements_page.before_at, settlements_page.before_id))
             order by s.closed_at desc, s.id desc
             limit least(greatest(settlements_page.max_rows, 1), 101)) p), '[]'));
end
$$;

-- One settlement with its entries, newest first (read-only). Answers {outcome}: ok {settlement,
-- entries} | not_found (unknown, another business's, or another tech's without balance.view_all).
create function ledger.settlement_view(business uuid, settlement uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved ledger.settlements;
begin
  if not platform.can(settlement_view.business, 'balance.view_own') then
    raise exception 'only someone who sees balances can read settlements'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from ledger.settlements s
   where s.id = settlement_view.settlement and s.business_id = settlement_view.business;
  if not found or (saved.tech_id is distinct from auth.uid()
                   and not platform.can(settlement_view.business, 'balance.view_all')) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'ok', 'settlement', ledger.settlement_answer(saved),
    'entries', coalesce((select jsonb_agg(ledger.entry_answer(e) order by e.created_at desc, e.id desc)
                           from ledger.settlement_entries se join ledger.entries e on e.id = se.entry_id
                          where se.settlement_id = saved.id), '[]'));
end
$$;

-- True when any entry of the job is in a settlement.
create function ledger.job_is_settled(job uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from ledger.entries e join ledger.settlement_entries se on se.entry_id = e.id
                  where e.job_id = job_is_settled.job)
$$;

-- Corrections: a job with a settled entry is locked (F5 "locks its jobs from change").
-- Same function as 20261214060000 with the settled check; answers settled for such a job.
create or replace function jobs.correct_check(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(correct_check.business, 'job.change_amount_after_close') then
    raise exception 'only someone who changes amounts after close can correct one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = correct_check.job and j.business_id = correct_check.business
     and j.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status <> 'done' then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  -- Waits for a "Close week" of this tech in flight, so the settled check below sees it.
  perform ledger.lock_tech_week(correct_check.business, current.tech_id);
  if ledger.job_is_settled(correct_check.job) then
    return jsonb_build_object('outcome', 'settled');
  end if;
  return jsonb_build_object('outcome', 'ok');
end
$$;

revoke execute on function ledger.refuse_settlement_change(),
  ledger.entry_answer(ledger.entries), ledger.settlement_answer(ledger.settlements),
  ledger.close_settlement(uuid, uuid),
  ledger.settlements_page(uuid, uuid, timestamptz, uuid, integer),
  ledger.settlement_view(uuid, uuid), ledger.job_is_settled(uuid),
  ledger.lock_tech_week(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function ledger.close_settlement(uuid, uuid),
  ledger.settlements_page(uuid, uuid, timestamptz, uuid, integer), ledger.settlement_view(uuid, uuid)
  to jovi_api;
