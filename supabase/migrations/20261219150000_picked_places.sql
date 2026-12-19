-- One paid Places lookup per picked job (B226). The API remembers the caller's resolved pick for
-- 24 hours and reads it back at create and edit, so the same place is not paid for twice.
-- Spec: agent-os/specs/2026-12-19-0310-places-one-lookup

-- One row per business, caller and place. Short-lived: read only inside 24 hours and swept daily
-- (Google allows keeping a place id any time and lat, lng up to 30 days).
create table jobs.picked_places (
  -- id: the audit log names each row by it.
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id) on delete restrict,
  user_id uuid not null,
  place_id text not null check (char_length(place_id) between 1 and 300),
  city text check (city is null or (char_length(city) between 1 and 100 and city = btrim(city))),
  postal_code text check (postal_code is null
                          or (char_length(postal_code) between 1 and 20
                              and postal_code = btrim(postal_code))),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  resolved_at timestamptz not null default now(),
  -- One pick per caller and place; leads with business_id like every index.
  constraint picked_places_one_per_caller unique (business_id, user_id, place_id)
);

create trigger audit after insert or update or delete on jobs.picked_places
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.picked_places', 'id', false),
  ('jobs.picked_places', 'business_id', false),
  ('jobs.picked_places', 'user_id', false),
  ('jobs.picked_places', 'place_id', true),
  ('jobs.picked_places', 'city', true),
  ('jobs.picked_places', 'postal_code', true),
  ('jobs.picked_places', 'lat', true),
  ('jobs.picked_places', 'lng', true),
  ('jobs.picked_places', 'resolved_at', false);

-- RLS on and no grant to authenticated: the point must never reach a device.
alter table jobs.picked_places enable row level security;
grant select, insert, update, delete on jobs.picked_places to service_role;

-- Remembers the caller's resolved pick ({city, postal_code, lat, lng}); a second resolve of the
-- same place replaces it. Needs job.create. Answers nothing.
create function jobs.remember_pick(business uuid, place_id text, place jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not platform.can(remember_pick.business, 'job.create') then
    raise exception 'only someone who creates jobs can remember a pick'
      using errcode = 'insufficient_privilege';
  end if;
  insert into jobs.picked_places as p (business_id, user_id, place_id, city, postal_code, lat, lng)
  values (remember_pick.business, auth.uid(), remember_pick.place_id,
          nullif(btrim(remember_pick.place ->> 'city'), ''),
          nullif(btrim(remember_pick.place ->> 'postal_code'), ''),
          (remember_pick.place ->> 'lat')::double precision,
          (remember_pick.place ->> 'lng')::double precision)
  -- By name: the place_id argument would make the column list ambiguous.
  on conflict on constraint picked_places_one_per_caller do update
     set city = excluded.city, postal_code = excluded.postal_code, lat = excluded.lat,
         lng = excluded.lng, resolved_at = now();
end
$$;

-- The caller's own pick of that place inside 24 hours as {city, postal_code, lat, lng}, else
-- null. Needs job.create.
create function jobs.picked_place(business uuid, place_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(picked_place.business, 'job.create') then
    raise exception 'only someone who creates jobs can read a pick'
      using errcode = 'insufficient_privilege';
  end if;
  return (select jsonb_build_object('city', p.city, 'postal_code', p.postal_code,
                                    'lat', p.lat, 'lng', p.lng)
            from jobs.picked_places p
           where p.business_id = picked_place.business and p.user_id = auth.uid()
             and p.place_id = picked_place.place_id
             and p.resolved_at > now() - interval '24 hours');
end
$$;

-- Whether a job id is free before the API pays for a place (B226): free (no job has it), here (a
-- live job of this business) or taken (any other job). Needs job.create. Says no more than
-- create_job's id_taken does.
create function jobs.job_id_state(business uuid, job uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  owner_business uuid;
  gone boolean;
begin
  if not platform.can(job_id_state.business, 'job.create') then
    raise exception 'only someone who creates jobs can check a job id'
      using errcode = 'insufficient_privilege';
  end if;
  select j.business_id, j.deleted_at is not null into owner_business, gone
    from jobs.jobs j where j.id = job_id_state.job;
  if not found then return 'free'; end if;
  if owner_business = job_id_state.business and not gone then return 'here'; end if;
  return 'taken';
end
$$;

revoke execute on function jobs.remember_pick(uuid, text, jsonb), jobs.picked_place(uuid, text),
  jobs.job_id_state(uuid, uuid) from public, anon, authenticated;
grant execute on function jobs.remember_pick(uuid, text, jsonb), jobs.picked_place(uuid, text),
  jobs.job_id_state(uuid, uuid) to jovi_api;

-- Deletes picks older than 24 hours; answers how many. Not security definer: the cron job runs it
-- as the owner. Safe to repeat.
create function jobs.delete_old_picks() returns integer
language plpgsql set search_path = '' as $$
declare
  deleted integer;
begin
  delete from jobs.picked_places p where p.resolved_at < now() - interval '24 hours';
  get diagnostics deleted = row_count;
  return deleted;
end
$$;

-- Only the owner (the cron job) runs it.
revoke execute on function jobs.delete_old_picks()
  from public, anon, authenticated, service_role, jovi_api;

-- Daily at 04:23 UTC (US night, away from the other sweeps). cron.schedule replaces a job of the
-- same name, so one job stays.
select cron.schedule('delete-old-picks', '23 4 * * *', 'select jobs.delete_old_picks()');
