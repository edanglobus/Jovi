-- Where a business works, so address suggestions near it come first (B626).
-- Spec: agent-os/specs/2026-12-25-2100-closed-early-near-addresses

-- The business's own address, as one line; null when none is saved.
create function identity.business_address_line(business uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(concat_ws(', ', nullif(b.address_street, ''), nullif(b.address_city, ''),
                          nullif(b.address_region, ''), nullif(b.address_postal_code, '')), '')
    from identity.businesses b
   where b.id = business_address_line.business and b.deleted_at is null
$$;

revoke execute on function identity.business_address_line(uuid)
  from public, anon, authenticated, service_role;

-- The middle of its newest picked addresses. Before the first one: a text to look up, its own
-- address, else its newest job's. All null: nothing is known yet.
create function jobs.usual_area(business uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  middle jsonb;
begin
  if not jobs.can_make_jobs(usual_area.business) then
    raise exception 'only someone who creates jobs can look up addresses'
      using errcode = 'insufficient_privilege';
  end if;
  -- The median, not the mean: one job in another state must not move the middle.
  select jsonb_build_object(
           'lat', percentile_cont(0.5) within group (order by p.lat),
           'lng', percentile_cont(0.5) within group (order by p.lng), 'text', null)
    into middle
    from (select j.lat, j.lng from jobs.job_places j
           where j.business_id = usual_area.business
           order by j.saved_at desc limit 100) p
  having count(*) > 0;
  return coalesce(middle, jsonb_build_object('lat', null, 'lng', null, 'text', coalesce(
    identity.business_address_line(usual_area.business),
    (select nullif(btrim(j.address), '') from jobs.jobs j
      where j.business_id = usual_area.business and j.deleted_at is null
        -- An erased customer's jobs keep this word in place of the address.
        and j.address <> 'erased'
      order by j.created_at desc limit 1))));
end
$$;

revoke execute on function jobs.usual_area(uuid) from public, anon, authenticated, service_role;
grant execute on function jobs.usual_area(uuid) to jovi_api;
