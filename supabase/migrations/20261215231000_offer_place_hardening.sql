-- B209: the distance cap counted in the database for the offer's whole life, and the offer's area
-- only while the offer is open. Spec: agent-os/specs/2026-12-15-2210-offer-place-hardening
-- Replaces dispatch.offer_point and dispatch.offer_view (20261215114000_offer_area.sql).

-- One distance count per measured offer. Signal-like (ids and a count, no personal data): no
-- audit trigger, or each measure would write an audit row (audit-and-delete.md).
create table dispatch.offer_measures (
  business_id uuid not null references identity.businesses (id) on delete restrict,
  offer_id uuid not null references dispatch.job_offers (id) on delete restrict,
  -- The offer's sent_at this count belongs to: an offer sent again counts from 1.
  sent_at timestamptz not null,
  hits integer not null check (hits between 1 and 10),
  primary key (business_id, offer_id)
);
-- The foreign key to the offer needs its own index (schema_rules.sql).
create index on dispatch.offer_measures (offer_id);

-- Only dispatch.offer_point (definer) touches rows: RLS on, no policy, no grant to
-- `authenticated` or jovi_api. Only service_role gets table rights, as on platform.queue (rls.md).
alter table dispatch.offer_measures enable row level security;
grant select, insert, update, delete on dispatch.offer_measures to service_role;

-- As before, but `area` only while the offer is open. A tech out of the job has no reason to see
-- it; an accepted job shows the full address. The key stays, so the shape does not change.
create or replace function dispatch.offer_view(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mine dispatch.job_offers;
  current jsonb;
  place jsonb;
begin
  if not platform.can(offer_view.business, 'job.accept') then
    raise exception 'only someone who accepts jobs has offers'
      using errcode = 'insufficient_privilege';
  end if;
  select * into mine from dispatch.job_offers o
   where o.job_id = offer_view.job and o.business_id = offer_view.business and o.tech_id = auth.uid();
  current := jobs.dispatch_view(offer_view.business, offer_view.job);
  if mine.id is null or current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if mine.answer is null then
    place := jobs.offer_place(offer_view.business, offer_view.job);
  end if;
  return jsonb_build_object('outcome', 'found', 'offer', jsonb_build_object(
    'job_id', mine.job_id, 'business_id', mine.business_id, 'job_type', current -> 'job_type',
    'urgent', current -> 'urgent', 'scheduled_at', current -> 'scheduled_at',
    'sent_at', mine.sent_at, 'state', coalesce(mine.answer, 'open'),
    'area', coalesce(place ->> 'city', place ->> 'postal_code')));
end
$$;

-- As before, plus a cap of 10 measures per offer life: each one narrows down where the customer
-- is, and an open offer can live for days. Checks in order: permission, open offer, then the
-- count. Only a job with a place is counted. Now volatile (it writes the count).
-- Answers {outcome}: found {point: {lat, lng} | null} | not_found | rate_limited.
create or replace function dispatch.offer_point(business uuid, job uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  mine dispatch.job_offers;
  place jsonb;
  counted integer;
begin
  if not platform.can(offer_point.business, 'job.accept') then
    raise exception 'only someone who accepts jobs has offers'
      using errcode = 'insufficient_privilege';
  end if;
  select * into mine from dispatch.job_offers o
   where o.job_id = offer_point.job and o.business_id = offer_point.business
     and o.tech_id = auth.uid() and o.answer is null;
  if mine.id is null or jobs.dispatch_view(offer_point.business, offer_point.job) is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  place := jobs.offer_place(offer_point.business, offer_point.job);
  if place is null then
    return jsonb_build_object('outcome', 'found', 'point', null);
  end if;
  -- One atomic take: a full count of this sending updates nothing, so no row comes back.
  insert into dispatch.offer_measures as m (business_id, offer_id, sent_at, hits)
  values (mine.business_id, mine.id, mine.sent_at, 1)
  on conflict (business_id, offer_id) do update
     set hits = case when m.sent_at = excluded.sent_at then m.hits + 1 else 1 end,
         sent_at = excluded.sent_at
   where m.sent_at <> excluded.sent_at or m.hits < 10
  returning m.hits into counted;
  if counted is null then
    return jsonb_build_object('outcome', 'rate_limited');
  end if;
  return jsonb_build_object('outcome', 'found', 'point',
    jsonb_build_object('lat', place -> 'lat', 'lng', place -> 'lng'));
end
$$;

revoke execute on function dispatch.offer_view(uuid, uuid), dispatch.offer_point(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function dispatch.offer_view(uuid, uuid), dispatch.offer_point(uuid, uuid)
  to jovi_api;
