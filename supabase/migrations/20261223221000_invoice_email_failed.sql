-- B451: an invoice email that failed for good is marked on the invoice, and the owner is told once.
-- Failed for good: the queue parked its item (a trigger plans 'documents.invoice_email_failed'), or
-- the provider refused it (the handler settles at once). A resend, or a rerun that works, clears it.
-- Spec: agent-os/specs/2026-12-23-0321-invoice-email-failed

-- Changing busy tables takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- last_email_id: the newest email asked for; only that one can set or clear the mark. Null on an
-- invoice whose email was queued before this shipped: then any of its emails counts.
alter table documents.invoices
  add column last_email_id uuid,
  add column email_failed_at timestamptz;
insert into audit.columns (table_name, column_name, personal) values
  ('documents.invoices', 'last_email_id', false),
  ('documents.invoices', 'email_failed_at', false);

-- As 20261222190000, but the mark alone does not move updated_at: a tech who added the job reads
-- updated_at, and a jump after the send would tell what the mark hides from them (B435).
drop trigger set_updated_at on documents.invoices;
create trigger set_updated_at before update on documents.invoices
  for each row when (new.email_failed_at is not distinct from old.email_failed_at
                     or to_jsonb(new) - 'email_failed_at' <> to_jsonb(old) - 'email_failed_at')
  execute function platform.set_updated_at();

-- As 20261223201000, and a new email or how it ended may move the two new columns.
create or replace function documents.keep_invoice_frozen() returns trigger
language plpgsql set search_path = '' as $$
declare
  may_change text[] := array['updated_at', 'deleted_at', 'email_asked_at', 'last_email_id',
                              'email_failed_at'];
begin
  if old.status = 'draft' then
    if tg_op = 'UPDATE' and new.status not in ('draft', 'sent', 'paid') then
      raise exception 'a draft can only be sent' using errcode = 'check_violation';
    end if;
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE' then
    raise exception 'a sent invoice is never deleted' using errcode = 'check_violation';
  end if;
  if old.status = 'sent' and new.status = 'paid' then
    may_change := may_change || array['status', 'paid_at', 'paid_by', 'payment_method'];
  elsif old.status = 'sent' and new.status = 'replaced' then
    may_change := may_change || array['status'];
  elsif old.status = 'paid' and new.status = 'sent'
        and new.paid_undone_by is not null and new.paid_undone_at >= old.paid_at
        and new.sent_paid_with is not distinct from documents.went_out_paid_with(old) then
    may_change := may_change || array['status', 'paid_at', 'paid_by', 'payment_method',
                                      'paid_undone_at', 'paid_undone_by', 'sent_paid_with'];
  end if;
  if num_nonnulls(new.customer_name, new.job_address, new.sent_to, new.note) = 0
     and documents.erasing() then
    may_change := may_change || array['customer_name', 'job_address', 'sent_to', 'note'];
  end if;
  if (to_jsonb(new) - may_change) <> (to_jsonb(old) - may_change) then
    raise exception 'a sent invoice is frozen: make a new version' using errcode = 'check_violation';
  end if;
  return new;
end
$$;

-- As 20261223070000, and it saves the new email as the newest.
create or replace function documents.queue_invoice_email(saved documents.invoices) returns void
language sql set search_path = '' as $$
  with asked as (
    update documents.invoices i set last_email_id = platform.uuid_v7()
     where i.id = saved.id
    returning i.last_email_id
  )
  insert into platform.queue (business_id, kind, payload)
  select saved.business_id, 'documents.email_invoice',
         jsonb_build_object('invoiceId', saved.id, 'emailId', asked.last_email_id,
                            'paid', saved.status = 'paid',
                            'logoId', files.current_logo(saved.business_id))
    from asked
$$;

-- As 20261223201000, and the mark goes: the new email is being tried.
create or replace function documents.resend_invoice(business uuid, invoice_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current documents.invoices := documents.find_invoice(resend_invoice.business, resend_invoice.invoice_id);
  job_now jsonb := jobs.invoice_job(resend_invoice.business, current.job_id, true);
  saved documents.invoices;
begin
  if job_now is null or job_now ->> 'address' is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  current := documents.find_invoice(resend_invoice.business, resend_invoice.invoice_id);
  if current.status not in ('sent', 'paid') then
    return jsonb_build_object('outcome', 'invoice_' || current.status);
  end if;
  if current.status = 'sent' and current.sent_paid_with is not null then
    return jsonb_build_object('outcome', 'sent_as_paid');
  end if;
  update documents.invoices i set email_asked_at = now(), email_failed_at = null
   where i.id = current.id
  returning * into saved;
  perform documents.queue_invoice_email(saved);
  return jsonb_build_object('outcome', 'resent', 'invoice', documents.invoice_answer(saved, job_now));
end
$$;

-- As 20261223213200, plus email_failed_at.
create or replace function documents.invoice_answer(saved documents.invoices, job jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', saved.id, 'business_id', saved.business_id, 'job_id', saved.job_id,
    'number', saved.number, 'version', saved.version,
    'previous_version_id', saved.previous_version_id, 'status', saved.status,
    'estimate_number', saved.estimate_number,
    'from', case when saved.status = 'draft' then documents.business_now(saved.business_id)
                 else jsonb_build_object('name', saved.business_name, 'phone', saved.business_phone,
                                         'address', saved.business_address) end,
    'bill_to', case when s.shown and b.address is not null
                    then jsonb_build_object('name', b.name, 'address', b.address) end,
    'sent_to', case when platform.can(saved.business_id, 'job.view_all') then saved.sent_to end,
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('text', l.text, 'quantity', l.quantity,
                                                           'unit_cents', l.unit_cents,
                                                           'total_cents', l.total_cents)
                                        order by l.position), '[]')
                from documents.invoice_lines l
               where l.business_id = saved.business_id and l.invoice_id = saved.id),
    'subtotal_cents', saved.subtotal_cents, 'tax_basis_points', saved.tax_basis_points,
    'tax_cents', saved.tax_cents, 'total_cents', saved.total_cents,
    'note', case when s.shown then saved.note end,
    'created_at', saved.created_at, 'updated_at', saved.updated_at, 'sent_at', saved.sent_at,
    -- Never to a tech who added the job, whatever email they typed: a mark, or none after a bad
    -- address, would tell whether the business knew the customer (B435). Nor once replaced or erased:
    -- nothing is left to resend.
    'email_failed_at', case when saved.sent_to is not null and saved.status <> 'replaced'
                             and jsonb_typeof(invoice_answer.job -> 'typed') is distinct from 'object'
                            then saved.email_failed_at end,
    'paid_at', saved.paid_at, 'payment_method', saved.payment_method)
    from (select (invoice_answer.job ->> 'show_details')::boolean as shown) s
   cross join lateral (
      select case when jsonb_typeof(invoice_answer.job -> 'typed') = 'object'
                  then invoice_answer.job -> 'typed' ->> 'name'
                  when saved.status = 'draft'
                  then customers.name_of(saved.business_id, (invoice_answer.job ->> 'customer_id')::uuid)
                  else saved.customer_name end as name,
             case when saved.status = 'draft' then invoice_answer.job ->> 'address'
                  else saved.job_address end as address) b
$$;

-- As 20261223213300, plus invoice_email_failed.
create or replace function messaging.is_category(category text) returns boolean
language sql immutable set search_path = '' as $$
  select is_category.category in ('job_offer', 'job_reminder', 'job_changed', 'week_closed',
    'fix_answered', 'offer_canceled', 'job_taken', 'job_not_taken', 'job_handed_back',
    'fix_requested', 'job_closed', 'job_stuck', 'job_added', 'invoice_email_failed', 'evening_summary',
    'new_device_login', 'export_ready')
$$;

-- A parked email -----------------------------------------------------------------------------------

-- Only plans: it runs inside platform.claim_queue too, where an error would stop the queue of every
-- business. The settling runs later as its own item. No platform.queue_kinds row, so no caller can add
-- one with platform.enqueue. Granted to no one.
create function documents.plan_invoice_email_failed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into platform.queue (business_id, kind, payload)
  values (new.business_id, 'documents.invoice_email_failed',
          jsonb_build_object('invoiceId', new.payload -> 'invoiceId', 'emailId', new.payload -> 'emailId'));
  return null;
end
$$;

create trigger plan_invoice_email_failed after update of state on platform.queue
  for each row when (new.kind = 'documents.email_invoice' and new.state = 'parked'
                     and old.state is distinct from new.state)
  execute function documents.plan_invoice_email_failed();

-- Settling -----------------------------------------------------------------------------------------

-- Door of jobs: keeps the job's row until commit, as a notice's foreign key will. Taken before the
-- invoice, the order of a resend (job, then invoice), so the two never wait for each other. Granted to
-- no one.
create function jobs.lock_for_notice(business uuid, job uuid) returns void
language sql set search_path = '' as $$
  select 1 from jobs.jobs j
   where j.business_id = lock_for_notice.business and j.id = lock_for_notice.job
     for key share
$$;

-- Door of messaging: tells each person who sees every job, also the one who sent the invoice. Answers
-- how many it told. Not safe to repeat: documents.settle_invoice_email calls it once per email. Granted
-- to no one.
create function messaging.notify_invoice_email_failed(business uuid, job uuid) returns integer
language plpgsql set search_path = '' as $$
declare
  holder uuid;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  foreach holder in array identity.permission_holder_ids(notify_invoice_email_failed.business, 'job.view_all') loop
    saved := messaging.record(notify_invoice_email_failed.business, holder, 'invoice_email_failed',
                              notify_invoice_email_failed.job);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return messaging.queue_pushes(jsonb_build_object('notifications', made));
end
$$;

-- How one email of an invoice ended, asked by the queue handlers with no caller (42501 with one). Safe
-- to repeat: only a change of the mark writes and tells. Answers {outcome: failed, notifications: n} |
-- {outcome: cleared} | {outcome: unchanged} (also an older email, a replaced or erased invoice).
create function documents.settle_invoice_email(business uuid, invoice_id uuid, email_id uuid, failed boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  job uuid;
begin
  if auth.uid() is not null then
    raise exception 'only the queue settles an invoice email' using errcode = 'insufficient_privilege';
  end if;
  job := (documents.find_invoice(settle_invoice_email.business, settle_invoice_email.invoice_id)).job_id;
  if settle_invoice_email.failed then
    perform jobs.lock_for_notice(settle_invoice_email.business, job);
  end if;
  update documents.invoices i
     set email_failed_at = case when settle_invoice_email.failed then now() end
   where i.business_id = settle_invoice_email.business and i.id = settle_invoice_email.invoice_id
     and i.deleted_at is null
     and coalesce(i.last_email_id, settle_invoice_email.email_id) = settle_invoice_email.email_id
     and (i.email_failed_at is null) = settle_invoice_email.failed
     and (not settle_invoice_email.failed
          or (i.status in ('sent', 'paid') and i.sent_to is not null));
  if not found then
    return jsonb_build_object('outcome', 'unchanged');
  end if;
  if not settle_invoice_email.failed then
    return jsonb_build_object('outcome', 'cleared');
  end if;
  return jsonb_build_object(
    'outcome', 'failed',
    'notifications', messaging.notify_invoice_email_failed(settle_invoice_email.business, job));
end
$$;

-- Default privileges revoke only from public: name every role.
revoke execute on function documents.plan_invoice_email_failed(), jobs.lock_for_notice(uuid, uuid),
  messaging.notify_invoice_email_failed(uuid, uuid),
  documents.settle_invoice_email(uuid, uuid, uuid, boolean)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function documents.settle_invoice_email(uuid, uuid, uuid, boolean) to jovi_api;
