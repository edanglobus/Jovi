-- B64: a deletion request also clears the GPS points on the events of the customer's jobs
-- (ADR 0011: the point is personal). No table change. Replaces jobs.erase_customer_details
-- (20261215063000_erase_cancel_reason.sql). jobs.refuse_event_change already allows clearing
-- lat, lng and accuracy_m and nothing else, and audit.columns marks the three personal.

-- Door for customers (B61): clears the personal details of every job of the customer (ADR 0011:
-- address, notes, custom fields, cancel reason, the GPS points of its events), soft-deleted jobs
-- too. One update per row and only where something is left, so the audit trigger writes one row
-- with them "changed" and a second erase writes nothing. Granted to no one.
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

  update jobs.job_events e
     set lat = null, lng = null, accuracy_m = null
    from jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and e.business_id = j.business_id
     and e.job_id = j.id
     and e.lat is not null;  -- a check keeps accuracy_m null without a point
end
$$;

revoke execute on function jobs.erase_customer_details(uuid, uuid)
  from public, anon, authenticated, service_role;
