-- Live check before an address lookup (B82): the token may still say job.create up to an hour
-- after a tech is disabled (B29), and each Places call costs money. The API runs this as the
-- caller before the maps call. Spec: agent-os/specs/2026-12-15-0156-address-autocomplete

-- Raises 42501 when the caller's live role can't create jobs in the business; else nothing.
create function jobs.check_job_create(business uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(check_job_create.business, 'job.create') then
    raise exception 'only someone who creates jobs can look up addresses'
      using errcode = 'insufficient_privilege';
  end if;
end;
$$;

revoke execute on function jobs.check_job_create(uuid) from public, anon, authenticated;
grant execute on function jobs.check_job_create(uuid) to jovi_api;
