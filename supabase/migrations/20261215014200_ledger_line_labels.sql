-- B142: a tech's ledger lines name the job type.
-- Spec: agent-os/specs/2026-12-15-0142-ledger-line-labels

-- Jobs' door for a job's type name, or null when the business has no such job. It ignores
-- deleted_at, so a soft deleted type or job still names its line. It is the live type name: a
-- rename changes it on old lines too.
-- It does not check the caller: only definer functions that already checked call it. Granted to
-- no one.
create function jobs.type_name(business uuid, job uuid) returns text
language sql stable set search_path = '' as $$
  select t.name
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
   where j.business_id = type_name.business and j.id = type_name.job
$$;

revoke execute on function jobs.type_name(uuid, uuid) from public, anon, authenticated, service_role;

-- Same as before (same checks, signature and grants), each entry now with job_type_name. Only
-- someone who already sees the line gets its name.
create or replace function ledger.entries_page(business uuid, tech uuid, before_at timestamptz,
                                               before_id uuid, max_rows integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(entries_page.business, 'balance.view_own') then
    raise exception 'only someone who sees balances can read lines'
      using errcode = 'insufficient_privilege';
  end if;
  if entries_page.tech is distinct from auth.uid()
     and not platform.can(entries_page.business, 'balance.view_all') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'ok', 'entries', coalesce((
    select jsonb_agg(ledger.entry_answer(p)
                     || jsonb_build_object(
                          'job_type_name', case when p.job_id is not null
                                                then jobs.type_name(p.business_id, p.job_id) end)
                     order by p.created_at desc, p.id desc)
      from (select e.* from ledger.entries e
             where e.business_id = entries_page.business and e.tech_id = entries_page.tech
               and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id)
               and (entries_page.before_at is null
                    or (e.created_at, e.id) < (entries_page.before_at, entries_page.before_id))
             order by e.created_at desc, e.id desc
             -- The API asks for its page size (at most 100) plus one, to know if more follow.
             limit least(greatest(entries_page.max_rows, 1), 101)) p), '[]'));
end
$$;
