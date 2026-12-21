-- B319: Past job's Timeline reads "Closed · receipt sent" when the receipt email went out
-- (product spec F6, design 73:4165). The JobDone listener marks the send after the email
-- provider took it; jobs.job_money answers the time. Rows are only added, never changed.
-- Spec: agent-os/specs/2026-12-21-1122-receipt-sent-mark

-- One mark per done job (done is final). No role reads it: only definer functions.
create table messaging.receipt_sends (
  -- id: the audit log names each row by it.
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id) on delete restrict,
  job_id uuid not null,
  sent_at timestamptz not null,
  created_at timestamptz not null default now(),
  -- One per job; leads with business_id like every index, and serves the foreign key.
  constraint receipt_sends_one unique (business_id, job_id),
  foreign key (business_id, job_id) references jobs.jobs (business_id, id)
);

create trigger audit after insert or update or delete on messaging.receipt_sends
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('messaging.receipt_sends', 'id', false),
  ('messaging.receipt_sends', 'business_id', false),
  ('messaging.receipt_sends', 'job_id', false),
  ('messaging.receipt_sends', 'sent_at', false),
  ('messaging.receipt_sends', 'created_at', false);

alter table messaging.receipt_sends enable row level security;
revoke all on messaging.receipt_sends from public, anon, authenticated, service_role, jovi_api;

-- With no caller (the JobDone listener), after the email went out. A retried send marks once,
-- keeping the first time.
create function messaging.mark_receipt_sent(business uuid, job uuid) returns void
language sql security definer set search_path = '' as $$
  insert into messaging.receipt_sends (business_id, job_id, sent_at)
  values (mark_receipt_sent.business, mark_receipt_sent.job, now())
  on conflict (business_id, job_id) do nothing;
$$;
revoke execute on function messaging.mark_receipt_sent(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function messaging.mark_receipt_sent(uuid, uuid) to jovi_api;

-- Door of messaging: when the job's receipt went out, or null. Granted to no one: only
-- jobs.job_money calls it.
create function messaging.receipt_sent_at(business uuid, job uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select s.sent_at from messaging.receipt_sends s
   where s.business_id = receipt_sent_at.business and s.job_id = receipt_sent_at.job;
$$;
revoke execute on function messaging.receipt_sent_at(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- jobs.job_money (migration 20261221103000) with receipt_sent_at added; the rest as before.
create or replace function jobs.job_money(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved jobs.jobs;
begin
  if not platform.can(job_money.business, 'job.view_all') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select * into saved from jobs.jobs j
   where j.id = job_money.job and j.business_id = job_money.business and j.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if saved.status <> 'done' or saved.amount_cents is null then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object('outcome', 'found', 'money', jsonb_build_object(
    'amount_cents', saved.amount_cents, 'payment_method', saved.payment_method,
    'paid_to', saved.paid_to, 'tech_percent', saved.tech_percent,
    'tech_name', case when saved.tech_id is not null
                      then identity.member_name(saved.business_id, saved.tech_id) end,
    'business_name', identity.business_name(saved.business_id),
    'tech_share_cents', saved.tech_share_cents,
    'business_share_cents', saved.business_share_cents,
    'parts_by_tech_cents', (select coalesce(sum(p.cost_cents), 0) from jobs.job_parts p
                             where p.business_id = saved.business_id and p.job_id = saved.id
                               and p.paid_by = 'tech'),
    'parts_by_business_cents', (select coalesce(sum(p.cost_cents), 0) from jobs.job_parts p
                                 where p.business_id = saved.business_id and p.job_id = saved.id
                                   and p.paid_by = 'business'),
    'receipt_sent_at', messaging.receipt_sent_at(saved.business_id, saved.id)));
end
$$;
revoke execute on function jobs.job_money(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function jobs.job_money(uuid, uuid) to jovi_api;
