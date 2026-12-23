-- B486: an edit and a send also check the estimate is still the one the person saw (seen_at, its
-- updatedAt), as a decision by hand does (20261223120000). Same functions but for that check:
-- edit_estimate as in 20261222140000, send_estimate as in 20261223213200.
-- Drop and create, as the argument list grows. seen_at has a default, so the API version still
-- running finds the new functions with its three and two arguments.
-- Spec: agent-os/specs/2026-12-23-0320-estimate-changed-check

drop function jobs.edit_estimate(uuid, uuid, jsonb);
drop function jobs.send_estimate(uuid, uuid);

create function jobs.edit_estimate(business uuid, estimate_id uuid, changes jsonb,
                                   seen_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.estimates := jobs.find_estimate(edit_estimate.business, edit_estimate.estimate_id, false);
  job_row jobs.jobs := jobs.estimate_job(edit_estimate.business, current.job_id, true);
  rate integer;
  subtotal bigint;
  tax bigint;
  saved jobs.estimates;
begin
  if job_row.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Read again under the job's lock: a write that waited sees the one before it.
  current := jobs.find_estimate(edit_estimate.business, edit_estimate.estimate_id, true);
  if job_row.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'job_closed');
  end if;
  if current.status <> 'draft' then
    return jsonb_build_object('outcome', 'estimate_frozen');
  end if;
  if jobs.estimate_approved(edit_estimate.business, current.job_id) then
    return jsonb_build_object('outcome', 'estimate_approved');
  end if;
  -- The API answers milliseconds, cut and not rounded. Equal, not "at or before": an edit that
  -- waited on the lock can save an older time than the one the person saw.
  if edit_estimate.seen_at is not null
     and date_trunc('milliseconds', current.updated_at) is distinct from edit_estimate.seen_at then
    return jsonb_build_object('outcome', 'estimate_changed');
  end if;
  rate := coalesce((edit_estimate.changes ->> 'tax_basis_points')::integer, current.tax_basis_points);
  subtotal := case when edit_estimate.changes ? 'lines'
                   then jobs.estimate_lines_subtotal(edit_estimate.changes -> 'lines')
                   else current.subtotal_cents end;
  tax := (subtotal * rate + 5000) / 10000;
  if subtotal + tax > 10000000 then
    return jsonb_build_object('outcome', 'total_too_large');
  end if;
  if edit_estimate.changes ? 'lines' then
    delete from jobs.estimate_lines l
     where l.business_id = edit_estimate.business and l.estimate_id = current.id;
    perform jobs.put_estimate_lines(edit_estimate.business, current.id, edit_estimate.changes -> 'lines');
  end if;
  update jobs.estimates e
     set tax_basis_points = rate,
         valid_days = coalesce((edit_estimate.changes ->> 'valid_days')::integer, e.valid_days),
         note = case when edit_estimate.changes ? 'note'
                     then nullif(pg_catalog.btrim(edit_estimate.changes ->> 'note'), '')
                     else e.note end,
         subtotal_cents = subtotal, tax_cents = tax, total_cents = subtotal + tax
   where e.id = current.id
  returning * into saved;
  return jsonb_build_object('outcome', 'edited', 'estimate', jobs.estimate_answer(saved));
end
$$;

create function jobs.send_estimate(business uuid, estimate_id uuid,
                                   seen_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.estimates := jobs.find_estimate(send_estimate.business, send_estimate.estimate_id, false);
  job_row jobs.jobs := jobs.estimate_job(send_estimate.business, current.job_id, true);
  saved jobs.estimates;
begin
  if job_row.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Read again under the job's lock: a write that waited sees the one before it.
  current := jobs.find_estimate(send_estimate.business, send_estimate.estimate_id, true);
  if job_row.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'job_closed');
  end if;
  if current.status <> 'draft' then
    return jsonb_build_object('outcome', 'estimate_frozen');
  end if;
  if jobs.estimate_approved(send_estimate.business, current.job_id) then
    return jsonb_build_object('outcome', 'estimate_approved');
  end if;
  if not exists (select 1 from jobs.estimate_lines l
                  where l.business_id = send_estimate.business and l.estimate_id = current.id) then
    return jsonb_build_object('outcome', 'no_lines');
  end if;
  -- The API answers milliseconds, cut and not rounded. Equal, not "at or before": an edit that
  -- waited on the lock can save an older time than the one the person saw.
  if send_estimate.seen_at is not null
     and date_trunc('milliseconds', current.updated_at) is distinct from send_estimate.seen_at then
    return jsonb_build_object('outcome', 'estimate_changed');
  end if;
  -- Yes or no only: the address never leaves the database here (a tech never sees it, B124).
  -- On a job the caller added only an email they typed counts: a saved one would tell (B435).
  if jobs.contact_seen(job_row) ->> 'email' is null then
    return jsonb_build_object('outcome', 'no_customer_email');
  end if;
  update jobs.estimates e set status = 'replaced'
   where e.business_id = send_estimate.business and e.id = current.previous_version_id
     and e.status = 'sent';
  update jobs.estimates e
     set status = 'sent', sent_at = now(),
         valid_until = now() + e.valid_days * interval '24 hours'
   where e.id = current.id
  returning * into saved;
  perform platform.add_event(send_estimate.business, 'EstimateSent', saved.sent_at,
                             jsonb_build_object('estimateId', saved.id));
  return jsonb_build_object('outcome', 'sent', 'estimate', jobs.estimate_answer(saved));
end
$$;

revoke execute on function jobs.edit_estimate(uuid, uuid, jsonb, timestamptz),
  jobs.send_estimate(uuid, uuid, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function jobs.edit_estimate(uuid, uuid, jsonb, timestamptz),
  jobs.send_estimate(uuid, uuid, timestamptz)
  to jovi_api;
