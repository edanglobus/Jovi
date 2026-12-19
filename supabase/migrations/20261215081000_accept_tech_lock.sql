-- B140: offer accept takes the same business + tech lock as assign (B23), so an assign waiting
-- behind an accept sees the accepted job. Spec: agent-os/specs/2026-12-15-0724-accept-overlap-lock

-- One home for the lock key, so assign and accept can never drift apart. Called only inside the
-- dispatch definer functions: granted to no one.
create function dispatch.lock_tech_time(business uuid, tech uuid) returns void
language sql set search_path = '' as $$
  select pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('jobs.tech_time:' || lock_tech_time.business || ':' || lock_tech_time.tech, 0));
$$;

revoke execute on function dispatch.lock_tech_time(uuid, uuid)
  from public, anon, authenticated, service_role;

-- Same function as 20261214203000, except the lock comes from the helper.
-- Lock order: job row (dispatch_view) -> tech lock -> offers.
create or replace function dispatch.assign_job(business uuid, job uuid, tech uuid, allow_overlap boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  busy uuid[];
  given jsonb;
begin
  if not platform.can(assign_job.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can assign one'
      using errcode = 'insufficient_privilege';
  end if;
  current := jobs.dispatch_view(assign_job.business, assign_job.job);
  if current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current ->> 'status' not in ('new', 'offered') then
    return jsonb_build_object('outcome', 'not_open');
  end if;
  if not (assign_job.tech = any (identity.accepter_ids(assign_job.business))) then
    return jsonb_build_object('outcome', 'bad_tech');
  end if;
  -- Two assigns (or an assign and an accept) for one tech at once: the second waits here, then
  -- sees the first one's job.
  perform dispatch.lock_tech_time(assign_job.business, assign_job.tech);
  if not coalesce(assign_job.allow_overlap, false) then
    busy := jobs.tech_busy_job_ids(assign_job.business, assign_job.tech, assign_job.job);
    if cardinality(busy) > 0 then
      return jsonb_build_object('outcome', 'tech_busy', 'busy_job_ids', to_jsonb(busy));
    end if;
  end if;
  given := jobs.give_to(assign_job.job, assign_job.tech, array['new', 'offered']);
  update dispatch.job_offers o
     set answer = case when o.tech_id = assign_job.tech then 'accepted' else 'taken' end,
         answered_at = now()
   where o.job_id = assign_job.job and o.answer is null;
  return jsonb_build_object('outcome', 'assigned', 'job', given);
end
$$;

-- Same function as 20261214142000, except an open offer takes the tech lock before give_to.
-- Lock order: job row -> own offer row (my_offer) -> tech lock, so it never waits in a circle
-- with assign. Overlap on accept stays allowed (needs Edan).
create or replace function dispatch.accept_offer(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mine dispatch.job_offers;
  given jsonb;
begin
  mine := dispatch.my_offer(accept_offer.business, accept_offer.job);
  if mine.id is null or mine.answer in ('declined', 'canceled') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if mine.answer = 'accepted' then
    select jobs.job_answer(j) into given from jobs.jobs j
     where j.id = accept_offer.job and j.tech_id = auth.uid() and j.deleted_at is null
       and j.status in ('accepted', 'on_the_way', 'arrived');
    if given is null then
      return jsonb_build_object('outcome', 'not_found');
    end if;
  elsif mine.answer is null then
    perform dispatch.lock_tech_time(accept_offer.business, auth.uid());
    given := jobs.give_to(accept_offer.job, auth.uid(), array['offered']);
  end if;
  if given is null then
    update dispatch.job_offers o set answer = 'taken', answered_at = now()
     where o.id = mine.id and o.answer is null;
    return jsonb_build_object('outcome', 'taken');
  end if;

  if mine.answer is null then
    update dispatch.job_offers o
       set answer = case when o.id = mine.id then 'accepted' else 'taken' end, answered_at = now()
     where o.job_id = accept_offer.job and o.answer is null;
  end if;
  return jsonb_build_object('outcome', 'accepted', 'job', given,
    'customer', customers.contact_by_id(accept_offer.business, (given ->> 'customer_id')::uuid));
end
$$;
