-- B161: a deletion request also clears a canceled job's cancel reason (ADR 0011: personal).
-- No table change. Replaces jobs.lock_closed_money (20261214060000_ledger_balance.sql) and
-- jobs.erase_customer_details (20261215020200_customer_erase.sql).

-- Same rules as before, plus one exception: cancel_reason may become null while jobs.erasing is
-- on and the update runs as the role that owns jobs.erase_customer_details, so service_role
-- can't pass by setting the flag itself (same guard as jobs.correcting). Every other locked
-- column stays locked under the flag.
create or replace function jobs.lock_closed_money() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status not in ('done', 'canceled') then
    return new;
  end if;
  if (new.tech_id, new.payment_method, new.paid_to, new.tech_percent, new.closed_at,
      new.closed_by)
     is distinct from (old.tech_id, old.payment_method, old.paid_to, old.tech_percent,
                       old.closed_at, old.closed_by)
     or (new.cancel_reason is distinct from old.cancel_reason
         and (new.cancel_reason is not null
              or coalesce(current_setting('jobs.erasing', true), '') <> 'on'
              or current_user <> (select r.rolname from pg_catalog.pg_proc p
                                    join pg_catalog.pg_roles r on r.oid = p.proowner
                                   where p.oid = 'jobs.erase_customer_details(uuid,uuid)'::pg_catalog.regprocedure)))
     or ((new.amount_cents, new.tech_share_cents, new.business_share_cents)
         is distinct from (old.amount_cents, old.tech_share_cents, old.business_share_cents)
         and (coalesce(current_setting('jobs.correcting', true), '') <> 'on'
              or current_user <> (select r.rolname from pg_catalog.pg_proc p
                                    join pg_catalog.pg_roles r on r.oid = p.proowner
                                   where p.oid = 'jobs.correct_amount(uuid,uuid,jsonb)'::pg_catalog.regprocedure))) then
    raise exception 'a closed job''s money changes only by a correction'
      using errcode = 'object_not_in_prerequisite_state';
  end if;
  return new;
end
$$;

-- Door for customers (B61): clears the personal details of every job of the customer (ADR 0011:
-- address, notes, custom fields, cancel reason), soft-deleted jobs too. One update per job, so
-- the audit trigger writes one row with them "changed". Granted to no one.
create or replace function jobs.erase_customer_details(business uuid, customer uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- No exception handler may wrap this update: an error must end the transaction, or the flag
  -- would stay on after it.
  perform pg_catalog.set_config('jobs.erasing', 'on', true);
  update jobs.jobs j
     set address = 'erased', notes = null, custom_fields = '{}', cancel_reason = null
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and (j.address, j.notes, j.custom_fields, j.cancel_reason)
         is distinct from ('erased', null, '{}'::jsonb, null);
  perform pg_catalog.set_config('jobs.erasing', '', true);
end
$$;

revoke execute on function jobs.lock_closed_money(), jobs.erase_customer_details(uuid, uuid)
  from public, anon, authenticated, service_role;
