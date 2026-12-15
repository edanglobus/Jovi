-- B62: the offer shows the job's general area (city, else ZIP) and the API works out how far it
-- is from the tech (F2). Spec: agent-os/specs/2026-12-15-1140-offer-area
-- New table only: jobs.jobs and dispatch.job_offers are not changed. Replaces dispatch.offer_view
-- (20261214002000_offer_accept.sql) and jobs.erase_customer_details
-- (20261215071000_erase_job_gps.sql).

-- The picked place of a job (Places details, ADR 0019): one row per job with a picked address.
-- Read and written only through the functions below, like the job address. Only saved_at, no
-- created_at or updated_at: a save replaces the whole row (upsert), so its last save is all we keep.
create table jobs.job_places (
  -- id: the audit log names each row by it.
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null,
  business_id uuid not null references identity.businesses (id) on delete restrict,
  city text check (city is null or (char_length(city) between 1 and 100 and city = btrim(city))),
  postal_code text check (postal_code is null
                          or (char_length(postal_code) between 1 and 20
                              and postal_code = btrim(postal_code))),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  saved_at timestamptz not null default now(),
  -- One place per job; leads with business_id like every index, and serves lookups by job.
  unique (business_id, job_id),
  -- The place's business is always the job's.
  foreign key (business_id, job_id) references jobs.jobs (business_id, id)
);

create trigger audit after insert or update or delete on jobs.job_places
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.job_places', 'id', false),
  ('jobs.job_places', 'job_id', false),
  ('jobs.job_places', 'business_id', false),
  ('jobs.job_places', 'city', true),
  ('jobs.job_places', 'postal_code', true),
  ('jobs.job_places', 'lat', true),
  ('jobs.job_places', 'lng', true),
  ('jobs.job_places', 'saved_at', false);

-- RLS on and no grant to authenticated: the point must never reach a device.
alter table jobs.job_places enable row level security;
grant select, insert, update, delete on jobs.job_places to service_role;

-- Saves the job's place ({city, postal_code, lat, lng}); null clears it. The API calls it in the
-- same transaction right after create_job or edit_job. Needs job.create.
-- Answers {outcome}: saved | not_found (no such live job in the business).
create function jobs.save_place(business uuid, job uuid, place jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not platform.can(save_place.business, 'job.create') then
    raise exception 'only someone who creates jobs can save their place'
      using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from jobs.jobs j
                  where j.id = save_place.job and j.business_id = save_place.business
                    and j.deleted_at is null) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if save_place.place is null or jsonb_typeof(save_place.place) = 'null' then
    delete from jobs.job_places p
     where p.job_id = save_place.job and p.business_id = save_place.business;
    return jsonb_build_object('outcome', 'saved');
  end if;
  insert into jobs.job_places as p (job_id, business_id, city, postal_code, lat, lng)
  values (save_place.job, save_place.business,
          nullif(btrim(save_place.place ->> 'city'), ''),
          nullif(btrim(save_place.place ->> 'postal_code'), ''),
          (save_place.place ->> 'lat')::double precision,
          (save_place.place ->> 'lng')::double precision)
  on conflict (business_id, job_id) do update
     set city = excluded.city, postal_code = excluded.postal_code, lat = excluded.lat,
         lng = excluded.lng, saved_at = now();
  return jsonb_build_object('outcome', 'saved');
end
$$;

-- The job's place, or null. Internal: no permission check, granted to no one.
create function jobs.offer_place(business uuid, job uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('city', p.city, 'postal_code', p.postal_code, 'lat', p.lat, 'lng', p.lng)
    from jobs.job_places p
   where p.job_id = offer_place.job and p.business_id = offer_place.business
$$;

-- The caller's offer as the tech sees it before accepting. Same as before, plus `area` (city,
-- else ZIP, else null). Never the street, unit or point.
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
  place := jobs.offer_place(offer_view.business, offer_view.job);
  return jsonb_build_object('outcome', 'found', 'offer', jsonb_build_object(
    'job_id', mine.job_id, 'business_id', mine.business_id, 'job_type', current -> 'job_type',
    'urgent', current -> 'urgent', 'scheduled_at', current -> 'scheduled_at',
    'sent_at', mine.sent_at, 'state', coalesce(mine.answer, 'open'),
    'area', coalesce(place ->> 'city', place ->> 'postal_code')));
end
$$;

-- The job's point for the caller's own open offer, so the API can answer miles. Declined, taken,
-- accepted or canceled offers answer not_found: past the offer there is no reason to measure, and
-- each call narrows down where the customer is. The point never leaves the API. Needs job.accept.
-- Answers {outcome}: found {point: {lat, lng} | null} | not_found.
create function dispatch.offer_point(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  place jsonb;
begin
  if not platform.can(offer_point.business, 'job.accept') then
    raise exception 'only someone who accepts jobs has offers'
      using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from dispatch.job_offers o
                  where o.job_id = offer_point.job and o.business_id = offer_point.business
                    and o.tech_id = auth.uid() and o.answer is null)
     or jobs.dispatch_view(offer_point.business, offer_point.job) is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  place := jobs.offer_place(offer_point.business, offer_point.job);
  return jsonb_build_object('outcome', 'found', 'point',
    case when place is null then null
         else jsonb_build_object('lat', place -> 'lat', 'lng', place -> 'lng') end);
end
$$;

-- Door for customers (B61): as before, and also deletes the places of the customer's jobs (their
-- city, ZIP and point are personal, ADR 0011).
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

  delete from jobs.job_places p
   using jobs.jobs j
   where j.business_id = erase_customer_details.business
     and j.customer_id = erase_customer_details.customer
     and p.business_id = j.business_id
     and p.job_id = j.id;
end
$$;

revoke execute on function jobs.save_place(uuid, uuid, jsonb), jobs.offer_place(uuid, uuid),
  dispatch.offer_view(uuid, uuid), dispatch.offer_point(uuid, uuid),
  jobs.erase_customer_details(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function jobs.save_place(uuid, uuid, jsonb), dispatch.offer_view(uuid, uuid),
  dispatch.offer_point(uuid, uuid)
  to jovi_api;
