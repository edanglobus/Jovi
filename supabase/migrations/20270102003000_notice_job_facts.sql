-- What a notification says about its job (B886): the kind of work, the town, the planned time, urgent
-- and whom it is about, so "Job taken" can say which job and by whom. Read live, as the reader sees
-- the job now: null when they may not see it. Never the customer, the street or money: a push shows
-- on a locked phone. Spec: agent-os/specs/2026-12-27-2050-notice-facts

-- Who took the job or handed it back just before a notice was saved: the job may have moved on since.
create function jobs.last_taken_by(business uuid, job uuid, until timestamptz) returns uuid
language sql stable set search_path = '' as $$
  select e.user_id
    from jobs.job_events e
   where e.business_id = last_taken_by.business and e.job_id = last_taken_by.job
     and e.to_status = 'accepted' and e.occurred_at <= last_taken_by.until
   order by e.seq desc
   limit 1
$$;

create function dispatch.last_handed_back_by(business uuid, job uuid, until timestamptz) returns uuid
language sql stable set search_path = '' as $$
  select h.tech_id
    from dispatch.hand_backs h
   where h.business_id = last_handed_back_by.business and h.job_id = last_handed_back_by.job
     and h.created_at <= last_handed_back_by.until
   order by h.created_at desc
   limit 1
$$;

-- plpgsql here and below keeps its plans from row to row: the page asks this up to 101 times.
create function jobs.notice_facts_seen_by_caller(business uuid, job uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  title text := jobs.title_seen_by_caller(notice_facts_seen_by_caller.business,
                                          notice_facts_seen_by_caller.job);
  place jsonb;
begin
  if title is null then return null; end if;
  place := jobs.offer_place(notice_facts_seen_by_caller.business, notice_facts_seen_by_caller.job);
  return (
    select jsonb_build_object('job_type', title,
                              'area', coalesce(place ->> 'city', place ->> 'postal_code'),
                              'scheduled_at', j.scheduled_at,
                              'urgent', j.urgent,
                              'tech_id', j.tech_id,
                              'accepted_at', j.accepted_at,
                              'added_by', (select a.added_by from jobs.tech_adds a
                                            where a.business_id = j.business_id and a.job_id = j.id))
      from jobs.jobs j
     where j.business_id = notice_facts_seen_by_caller.business
       and j.id = notice_facts_seen_by_caller.job);
end
$$;

-- The tech is named only to a person who sees every job. A notice about no tech (nobody took it, an
-- offer, a change of your own job) names nobody, and neither does one about a tech who no longer has
-- the job, where who it was isn't known.
create function messaging.job_facts(n messaging.notifications) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  seen jsonb;
  tech uuid;
begin
  if n.job_id is null then return null; end if;
  seen := jobs.notice_facts_seen_by_caller(n.business_id, n.job_id);
  if seen is null then return null; end if;
  if platform.can(n.business_id, 'job.view_all') then
    tech := case
      when n.category = 'job_taken' then jobs.last_taken_by(n.business_id, n.job_id, n.created_at)
      when n.category = 'job_handed_back'
        then dispatch.last_handed_back_by(n.business_id, n.job_id, n.created_at)
      when n.category = 'job_added' then (seen ->> 'added_by')::uuid
      when n.category in ('job_closed', 'job_stuck', 'fix_requested')
           and (seen ->> 'accepted_at')::timestamptz <= n.created_at then (seen ->> 'tech_id')::uuid
    end;
  end if;
  return (seen - array['tech_id', 'accepted_at', 'added_by']) || jsonb_build_object(
    'tech_first_name',
    nullif(split_part(btrim(identity.member_name(n.business_id, tech)), ' ', 1), ''));
end
$$;

-- For the words of a push of a saved notice, read as the person it goes to.
create function messaging.notice_facts(notification uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('facts', messaging.job_facts(n),
                            'time_zone', identity.member_time_zone(n.business_id))
    from messaging.notifications n
   where n.id = notice_facts.notification and n.user_id = auth.uid()
     and n.business_id = any (platform.my_business_ids())
$$;

-- As in 20261227170000, plus `job`.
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
                          'job_title', f.facts -> 'job_type',
                          'job_number', c.seen -> 'number',
                          'amount_cents', c.seen -> 'amount_cents',
                          'tax_cents', c.seen -> 'tax_cents',
                          'job', f.facts)
                     -- Only on rows about an export, so every other row answers as before.
                     || case when p.export_id is not null
                             then jsonb_build_object('export_id', p.export_id) else '{}' end
                     || case when p.category = 'job_added'
                             then jsonb_build_object('added_job',
                                    jobs.added_notice_seen_by_caller(p.business_id, p.job_id))
                             else '{}' end
                     order by p.created_at desc, p.id desc)
      from (select n.* from messaging.notifications n
             where n.user_id = auth.uid() and n.business_id = any (mine)
               and (notifications_page.business is null or n.business_id = notifications_page.business)
               and (notifications_page.before_at is null
                    or (n.created_at, n.id) < (notifications_page.before_at, notifications_page.before_id))
             order by n.created_at desc, n.id desc
             -- The API asks for its page size (at most 100) plus one, to know if more follow.
             limit least(greatest(notifications_page.max_rows, 1), 101)) p
      cross join lateral (
        select case when p.category = 'job_closed' and p.job_id is not null
                    then jobs.closed_notice_seen_by_caller(p.business_id, p.job_id) end as seen) c
      -- offset 0: worked out once a row, though it is read twice.
      cross join lateral (select messaging.job_facts(p.*) as facts offset 0) f),
    '[]'));
end
$$;

revoke all on function
  jobs.last_taken_by(uuid, uuid, timestamptz), dispatch.last_handed_back_by(uuid, uuid, timestamptz),
  jobs.notice_facts_seen_by_caller(uuid, uuid), messaging.job_facts(messaging.notifications),
  messaging.notice_facts(uuid)
  from public, anon, authenticated, service_role;
grant execute on function messaging.notice_facts(uuid) to jovi_api;
