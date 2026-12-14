-- B12: the New job screen lists a business's job types. Spec: agent-os/specs/2026-12-14-1150-create-job-screen
-- Read through a definer function like every API call (ADR 0014); any member may read them,
-- as the RLS policy job_types_read already lets them.

-- Answers the business's live job types in pack order. Refuses (42501) anyone not in it.
create function jobs.list_job_types(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (list_job_types.business = any (platform.my_business_ids())) then
    raise exception 'only a member of the business can list its job types'
      using errcode = 'insufficient_privilege';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', jt.id, 'key', jt.key, 'name', jt.name, 'icon', jt.icon,
             'duration_minutes', jt.duration_minutes, 'price_min_cents', jt.price_min_cents,
             'price_max_cents', jt.price_max_cents, 'fields', jt.fields) order by jt.sort, jt.key), '[]')
      from jobs.job_types jt
     where jt.business_id = list_job_types.business and jt.deleted_at is null);
end
$$;

revoke execute on function jobs.list_job_types(uuid) from public, anon, authenticated;
grant execute on function jobs.list_job_types(uuid) to jovi_api;
