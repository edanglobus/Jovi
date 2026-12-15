-- B141: notification rows show the job title (its type name) and the business name.
-- Spec: agent-os/specs/2026-12-14-2355-notification-titles

-- Identity's door for a business name. It does not check the caller and returns the name of a
-- deleted business too (never null for a real row, so a deleted business can't break the page).
-- So every caller must keep only rows whose business is in platform.my_business_ids (live
-- businesses the caller is an active member of), as notifications_page does. Granted to no one;
-- only definer functions call it.
create function identity.business_name(business uuid) returns text
language sql stable set search_path = '' as $$
  select b.name from identity.businesses b where b.id = business_name.business
$$;

-- The job's type name, or null when the caller may not see the job now (8.6, same rule as the
-- jobs.jobs policies): the owner sees any live job; a tech sees the job they hold while it is
-- active, or one they have an open offer on. A declined, taken or canceled offer, a closed or
-- canceled job, a deleted job or job type, a business the caller left: null. The 24-hour rule
-- (B25) will widen this. Both helpers are security invoker and run only inside the definer
-- notifications_page, so they check the caller themselves (business filter again: defense in
-- depth). Granted to no one.
create function jobs.title_seen_by_caller(business uuid, job uuid) returns text
language sql stable set search_path = '' as $$
  select t.name
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
                         and t.deleted_at is null
   where j.business_id = title_seen_by_caller.business and j.id = title_seen_by_caller.job
     and j.deleted_at is null
     and j.business_id = any (platform.my_business_ids())
     and (platform.can(j.business_id, 'job.view_all')
          or (j.tech_id = auth.uid() and j.status in ('accepted', 'on_the_way', 'arrived'))
          or (j.status = 'offered'
              and auth.uid() = any (dispatch.open_offer_tech_ids(j.business_id, j.id))))
$$;

revoke execute on function identity.business_name(uuid), jobs.title_seen_by_caller(uuid, uuid)
  from public, anon, authenticated, service_role;

-- Same as before, each row now with business_name and job_title. Rows of businesses the caller
-- left are out (platform.my_business_ids, read live), so they get no name and no title.
create or replace function messaging.notifications_page(business uuid, before_at timestamptz,
                                                        before_id uuid, max_rows integer)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  mine uuid[] := platform.my_business_ids();
begin
  if notifications_page.business is not null and not (notifications_page.business = any (mine)) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'ok', 'notifications', coalesce((
    select jsonb_agg(messaging.notification_answer(p)
                     || jsonb_build_object(
                          'business_name', identity.business_name(p.business_id),
                          'job_title', case when p.job_id is not null
                                            then jobs.title_seen_by_caller(p.business_id, p.job_id) end)
                     order by p.created_at desc, p.id desc)
      from (select n.* from messaging.notifications n
             where n.user_id = auth.uid() and n.business_id = any (mine)
               and (notifications_page.business is null or n.business_id = notifications_page.business)
               and (notifications_page.before_at is null
                    or (n.created_at, n.id) < (notifications_page.before_at, notifications_page.before_id))
             order by n.created_at desc, n.id desc
             -- The API asks for its page size (at most 100) plus one, to know if more follow.
             limit least(greatest(notifications_page.max_rows, 1), 101)) p), '[]'));
end
$$;
