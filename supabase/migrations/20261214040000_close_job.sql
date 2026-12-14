-- Close job (F4, B16): money and parts on the job, one ledger move for the tech, and the
-- idempotency key store for money routes. Spec: agent-os/specs/2026-12-14-0400-close-job

-- Idempotency keys -----------------------------------------------------------------------------

-- The API runs the key functions below; the app roles already have usage.
grant usage on schema platform to jovi_api;

-- One row per action a caller sent with an Idempotency-Key, saved in the same transaction as the
-- action, so a retry gets the first answer (standards/api/http-contract.md). A failed action
-- rolls back and keeps no key.
create table platform.idempotency_keys (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  user_id uuid not null references identity.users (id),
  key uuid not null,
  -- SHA-256 (hex) of the route, its path params and its body.
  request_hash text not null check (request_hash ~ '^[0-9a-f]{64}$'),
  -- Null only inside the transaction that claimed the key.
  answer jsonb,
  created_at timestamptz not null default now(),
  constraint idempotency_keys_one_per_caller unique (business_id, user_id, key)
);

create trigger audit after insert or update or delete on platform.idempotency_keys
  for each row execute function audit.capture_change();
-- The answer can hold a customer's details, so it is personal (ADR 0011).
insert into audit.columns (table_name, column_name, personal) values
  ('platform.idempotency_keys', 'id', false),
  ('platform.idempotency_keys', 'business_id', false),
  ('platform.idempotency_keys', 'user_id', false),
  ('platform.idempotency_keys', 'key', false),
  ('platform.idempotency_keys', 'request_hash', false),
  ('platform.idempotency_keys', 'answer', true),
  ('platform.idempotency_keys', 'created_at', false);

-- Only the API reads keys, through the functions below: RLS on, no policy, no grant to the app.
alter table platform.idempotency_keys enable row level security;
grant select, insert, update, delete on platform.idempotency_keys to service_role;

-- Claims a key for the caller (auth.uid()) in a business they are in. Answers {outcome}: new |
-- repeat {answer} | reused (the key came before with another request). Two sends of one key at
-- once: the second waits on the unique index until the first commits or rolls back.
create function platform.claim_idempotency_key(business uuid, key uuid, request_hash text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  saved platform.idempotency_keys;
begin
  if me is null or not (claim_idempotency_key.business = any (platform.my_business_ids())) then
    raise exception 'only a member of the business can use a key there'
      using errcode = 'insufficient_privilege';
  end if;
  insert into platform.idempotency_keys (business_id, user_id, key, request_hash)
  values (claim_idempotency_key.business, me, claim_idempotency_key.key,
          claim_idempotency_key.request_hash)
  on conflict on constraint idempotency_keys_one_per_caller do nothing;
  if found then
    return jsonb_build_object('outcome', 'new');
  end if;
  select * into saved from platform.idempotency_keys k
   where k.business_id = claim_idempotency_key.business and k.user_id = me
     and k.key = claim_idempotency_key.key;
  -- A key answers for 24 hours (B68 deletes old ones); after that it is spent, so an old answer
  -- with a customer's address never comes back.
  if saved.request_hash <> claim_idempotency_key.request_hash or saved.answer is null
     or saved.created_at < now() - interval '24 hours' then
    return jsonb_build_object('outcome', 'reused');
  end if;
  return jsonb_build_object('outcome', 'repeat', 'answer', saved.answer);
end
$$;

-- Saves the answer of the caller's claimed key, in the action's transaction.
create function platform.save_idempotency_answer(business uuid, key uuid, answer jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update platform.idempotency_keys k set answer = save_idempotency_answer.answer
   where k.business_id = save_idempotency_answer.business and k.user_id = auth.uid()
     and k.key = save_idempotency_answer.key and k.answer is null;
  if not found then
    raise exception 'no open claim for this key' using errcode = 'no_data_found';
  end if;
  return '{}'::jsonb;
end
$$;

-- Ledger -----------------------------------------------------------------------------------------

create schema ledger;
grant usage on schema ledger to authenticated, service_role;

-- One signed money line for a tech (glossary "Ledger entry"), from the tech's side: positive, the
-- business owes the tech. Never edited or deleted; a fix is a new entry (B17).
create table ledger.entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  tech_id uuid not null references identity.users (id),
  job_id uuid,
  kind text not null check (kind in ('job')),
  cents bigint not null,
  -- Null when no person wrote it (the database owner).
  created_by uuid references identity.users (id),
  created_at timestamptz not null default now(),
  foreign key (business_id, job_id) references jobs.jobs (business_id, id),
  check (kind <> 'job' or job_id is not null)
);
create index entries_business_tech on ledger.entries (business_id, tech_id, created_at);
-- A job closes once, so it has one job move.
create unique index entries_one_job_move on ledger.entries (job_id) where kind = 'job';

create function ledger.refuse_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'ledger.entries is append-only: % is not allowed', tg_op;
end
$$;
create trigger refuse_update_delete before update or delete on ledger.entries
  for each row execute function ledger.refuse_change();
create trigger refuse_truncate before truncate on ledger.entries
  for each statement execute function ledger.refuse_change();

create trigger audit after insert or update or delete on ledger.entries
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('ledger.entries', 'id', false),
  ('ledger.entries', 'business_id', false),
  ('ledger.entries', 'tech_id', false),
  ('ledger.entries', 'job_id', false),
  ('ledger.entries', 'kind', false),
  ('ledger.entries', 'cents', false),
  ('ledger.entries', 'created_by', false),
  ('ledger.entries', 'created_at', false);

alter table ledger.entries enable row level security;
grant select on ledger.entries to authenticated, service_role;
-- 8.6 Balances: the owner sees every tech's lines, a tech only their own.
create policy entries_read on ledger.entries for select to authenticated
  using ((select platform.can(business_id, 'balance.view_all'))
         or (tech_id = (select auth.uid())
             and business_id = any ((select platform.my_business_ids())::uuid[])));

-- The ledger's doors for jobs (granted to no one; jobs.close_job calls them).
create function ledger.record_job_close(business uuid, tech uuid, job uuid, cents bigint)
returns void
language sql security definer set search_path = '' as $$
  insert into ledger.entries (business_id, tech_id, job_id, kind, cents, created_by)
  values (record_job_close.business, record_job_close.tech, record_job_close.job, 'job',
          record_job_close.cents, auth.uid())
$$;

create function ledger.job_move_cents(job uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select e.cents from ledger.entries e where e.job_id = job_move_cents.job and e.kind = 'job'
$$;

-- Identity's door for the split: the tech's own percent and the business default.
create function identity.split_percents(business uuid, tech uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tech_percent', m.tech_percent,
                            'business_percent', b.default_tech_percent)
    from identity.businesses b
    left join identity.memberships m
      on m.business_id = b.id and m.user_id = split_percents.tech and m.deleted_at is null
   where b.id = split_percents.business
$$;

-- Close on the job -------------------------------------------------------------------------------

alter table jobs.jobs
  add column amount_cents bigint check (amount_cents >= 0),
  add column payment_method text check (payment_method in ('cash', 'card', 'check', 'zelle', 'venmo')),
  add column paid_to text check (paid_to in ('tech', 'business')),
  add column tech_percent smallint check (tech_percent between 0 and 100),
  add column tech_share_cents bigint,
  add column business_share_cents bigint,
  add column closed_at timestamptz,
  add column closed_by uuid references identity.users (id),
  add column cancel_reason text check (length(btrim(cancel_reason)) between 1 and 300),
  -- The money is all there or not at all, and the shares add up to the amount (F4).
  add constraint jobs_close_money check (
    num_nulls(amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
              business_share_cents) in (0, 6)
    and (amount_cents is null or tech_share_cents + business_share_cents = amount_cents));
-- ADR 0011: the cancel reason is free text that may name the customer. Amounts keep before/after.
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.jobs', 'amount_cents', false),
  ('jobs.jobs', 'payment_method', false),
  ('jobs.jobs', 'paid_to', false),
  ('jobs.jobs', 'tech_percent', false),
  ('jobs.jobs', 'tech_share_cents', false),
  ('jobs.jobs', 'business_share_cents', false),
  ('jobs.jobs', 'closed_at', false),
  ('jobs.jobs', 'closed_by', false),
  ('jobs.jobs', 'cancel_reason', true);

-- Part lines of a closed job (glossary "Part line"), in the order sent.
create table jobs.job_parts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  job_id uuid not null,
  line smallint not null check (line between 1 and 50),
  name text not null check (length(btrim(name)) between 1 and 100),
  quantity smallint not null check (quantity between 1 and 999),
  -- Cents for the whole line.
  cost_cents bigint not null check (cost_cents >= 0),
  paid_by text not null check (paid_by in ('tech', 'business')),
  created_at timestamptz not null default now(),
  foreign key (business_id, job_id) references jobs.jobs (business_id, id),
  unique (job_id, line)
);
create index job_parts_business_job on jobs.job_parts (business_id, job_id);

create trigger audit after insert or update or delete on jobs.job_parts
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.job_parts', 'id', false),
  ('jobs.job_parts', 'business_id', false),
  ('jobs.job_parts', 'job_id', false),
  ('jobs.job_parts', 'line', false),
  ('jobs.job_parts', 'name', false),
  ('jobs.job_parts', 'quantity', false),
  ('jobs.job_parts', 'cost_cents', false),
  ('jobs.job_parts', 'paid_by', false),
  ('jobs.job_parts', 'created_at', false);

alter table jobs.job_parts enable row level security;
grant select on jobs.job_parts to authenticated;
grant select, insert, update, delete on jobs.job_parts to service_role;
-- Like jobs: whoever sees every job sees its parts, while the job is live.
create policy job_parts_read on jobs.job_parts for select to authenticated
  using ((select platform.can(business_id, 'job.view_all'))
         and exists (select 1 from jobs.jobs j
                      where j.id = job_parts.job_id and j.business_id = job_parts.business_id
                        and j.deleted_at is null));

-- Checks a close and locks the job row (first, as every writer of a job does). Needs job.close;
-- the job is the caller's own or they see every job (8.6). Done only from arrived; customer
-- canceled once the job is given to someone. Answers {outcome}: ok {tech_id} | not_found | illegal.
create function jobs.close_check(business uuid, job uuid, result text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(close_check.business, 'job.close') then
    raise exception 'only someone who closes jobs can close one'
      using errcode = 'insufficient_privilege';
  end if;
  if close_check.result is null or close_check.result not in ('done', 'customer_canceled') then
    raise exception 'a close is done or customer_canceled, not %', close_check.result
      using errcode = 'invalid_parameter_value';
  end if;
  select * into current from jobs.jobs j
   where j.id = close_check.job and j.business_id = close_check.business and j.deleted_at is null
     for update;
  if not found or (current.tech_id is distinct from auth.uid()
                   and not platform.can(close_check.business, 'job.view_all')) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if (close_check.result = 'done' and current.status <> 'arrived')
     or (close_check.result = 'customer_canceled'
         and current.status not in ('accepted', 'on_the_way', 'arrived')) then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object('outcome', 'ok', 'tech_id', current.tech_id);
end
$$;

-- What the API needs to split, with the job locked: the tech and both percents.
-- Answers {outcome}: ready {tech_id, tech_percent, business_percent} | not_found | illegal.
create function jobs.close_view(business uuid, job uuid, result text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  checked jsonb := jobs.close_check(close_view.business, close_view.job, close_view.result);
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  return jsonb_build_object('outcome', 'ready', 'tech_id', checked -> 'tech_id')
         || identity.split_percents(close_view.business, (checked ->> 'tech_id')::uuid);
end
$$;

-- The close part of the answer (contract closeSchema, snake case).
create function jobs.close_answer(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'result', case saved.status when 'done' then 'done' else 'customer_canceled' end,
    'closed_at', saved.closed_at, 'closed_by', saved.closed_by,
    'cancel_reason', saved.cancel_reason,
    'money', case when saved.amount_cents is not null then jsonb_build_object(
      'amount_cents', saved.amount_cents,
      'parts', coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'quantity', p.quantity,
                                                             'cost_cents', p.cost_cents, 'paid_by', p.paid_by)
                                          order by p.line)
                           from jobs.job_parts p where p.job_id = saved.id), '[]'),
      'parts_cents', coalesce((select sum(p.cost_cents) from jobs.job_parts p where p.job_id = saved.id), 0),
      'payment_method', saved.payment_method, 'paid_to', saved.paid_to,
      'tech_percent', saved.tech_percent, 'tech_share_cents', saved.tech_share_cents,
      'business_share_cents', saved.business_share_cents,
      'balance_change_cents', ledger.job_move_cents(saved.id)) end)
$$;

-- Closes a job as done with the money the API split (keys of money: amount_cents, parts [{name,
-- quantity, cost_cents, paid_by}], payment_method, paid_to, tech_percent, tech_share_cents,
-- business_share_cents, balance_change_cents), and writes the tech's ledger move. Or closes it as
-- customer canceled with a reason and no money. Answers {outcome}: closed {job, close} |
-- not_found | illegal.
create function jobs.close_job(business uuid, job uuid, result text, money jsonb, cancel_reason text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  checked jsonb := jobs.close_check(close_job.business, close_job.job, close_job.result);
  saved jobs.jobs;
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  if close_job.result = 'done' then
    if close_job.money is null or close_job.cancel_reason is not null then
      raise exception 'done needs money and no cancel reason' using errcode = 'invalid_parameter_value';
    end if;
    update jobs.jobs j set status = 'done',
           amount_cents = (close_job.money ->> 'amount_cents')::bigint,
           payment_method = close_job.money ->> 'payment_method',
           paid_to = close_job.money ->> 'paid_to',
           tech_percent = (close_job.money ->> 'tech_percent')::smallint,
           tech_share_cents = (close_job.money ->> 'tech_share_cents')::bigint,
           business_share_cents = (close_job.money ->> 'business_share_cents')::bigint,
           closed_at = now(), closed_by = auth.uid()
     where j.id = close_job.job
    returning * into saved;
    insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by)
    select close_job.business, close_job.job, line, btrim(p ->> 'name'), (p ->> 'quantity')::smallint,
           (p ->> 'cost_cents')::bigint, p ->> 'paid_by'
      from jsonb_array_elements(coalesce(close_job.money -> 'parts', '[]')) with ordinality as e(p, line);
    -- The move must match the shares: whoever holds the money owes the other side its share.
    if (close_job.money ->> 'balance_change_cents')::bigint is distinct from
       (case saved.paid_to when 'tech' then 0 - saved.business_share_cents
                           else saved.tech_share_cents end) then
      raise exception 'the ledger move does not match the shares and who was paid'
        using errcode = 'invalid_parameter_value';
    end if;
    perform ledger.record_job_close(close_job.business, saved.tech_id, close_job.job,
                                    (close_job.money ->> 'balance_change_cents')::bigint);
  else
    if close_job.money is not null or close_job.cancel_reason is null then
      raise exception 'a canceled job needs a reason and has no money'
        using errcode = 'invalid_parameter_value';
    end if;
    update jobs.jobs j set status = 'canceled', cancel_reason = btrim(close_job.cancel_reason),
           closed_at = now(), closed_by = auth.uid()
     where j.id = close_job.job
    returning * into saved;
  end if;
  return jsonb_build_object('outcome', 'closed', 'job', jobs.job_answer(saved),
                            'close', jobs.close_answer(saved));
end
$$;

revoke execute on function platform.claim_idempotency_key(uuid, uuid, text),
  platform.save_idempotency_answer(uuid, uuid, jsonb), ledger.refuse_change(),
  ledger.record_job_close(uuid, uuid, uuid, bigint), ledger.job_move_cents(uuid),
  identity.split_percents(uuid, uuid), jobs.close_check(uuid, uuid, text),
  jobs.close_view(uuid, uuid, text), jobs.close_answer(jobs.jobs),
  jobs.close_job(uuid, uuid, text, jsonb, text)
  from public, anon, authenticated, service_role;
grant execute on function platform.claim_idempotency_key(uuid, uuid, text),
  platform.save_idempotency_answer(uuid, uuid, jsonb), jobs.close_view(uuid, uuid, text),
  jobs.close_job(uuid, uuid, text, jsonb, text)
  to jovi_api;
