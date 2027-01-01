-- What a job_changed notice is about (B993): given to you, taken off your list, canceled, or changed.
-- One notice said "New, changed or canceled job" for all four. It is worked out as the notice is
-- saved, in the change's own transaction: later the job may have moved on, and its old tech can no
-- longer see it. Spec: agent-os/specs/2027-01-01-2030-qa-new-look

set local lock_timeout = '5s';

-- Null on notices from before this, and on every other category.
alter table messaging.notifications add column job_change text;
alter table messaging.notifications add constraint notifications_job_change_known
  check (job_change in ('assigned', 'moved', 'canceled', 'changed')) not valid;

insert into audit.columns (table_name, column_name, personal) values
  ('messaging.notifications', 'job_change', false);

-- What happened to the job for this tech (moved: someone else has it, or nobody yet), asked in the transaction that did it.
create function jobs.change_for_tech(business uuid, job uuid, tech uuid) returns text
language sql stable set search_path = '' as $$
  select case
           when j.status = 'canceled' then 'canceled'
           when j.tech_id is distinct from change_for_tech.tech then 'moved'
           -- Times of events are the clock's, so one of this transaction is never before its start.
           when exists (select from jobs.job_events e
                         where e.business_id = j.business_id and e.job_id = j.id
                           and e.to_status = 'accepted' and e.occurred_at >= transaction_timestamp())
             then 'assigned'
           else 'changed'
         end
    from jobs.jobs j
   where j.business_id = change_for_tech.business and j.id = change_for_tech.job
$$;

-- As before, plus job_change.
create or replace function messaging.notify_job_changed(business uuid, job uuid, tech uuid)
returns boolean
language plpgsql set search_path = '' as $$
declare
  saved messaging.notifications;
begin
  saved := messaging.record(notify_job_changed.business, notify_job_changed.tech, 'job_changed',
                            notify_job_changed.job);
  if saved.id is null then
    return false;
  end if;
  update messaging.notifications n
     set job_change = jobs.change_for_tech(notify_job_changed.business, notify_job_changed.job,
                                           notify_job_changed.tech)
   where n.id = saved.id;
  perform messaging.queue_pushes(
    jsonb_build_object('notifications', jsonb_build_array(messaging.sent_answer(saved))));
  return true;
end
$$;

-- As in 20270102003000, plus job_change: a tech who lost the job gets no facts, only this.
create or replace function messaging.notice_facts(notification uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('facts', messaging.job_facts(n),
                            'job_change', n.job_change,
                            'time_zone', identity.member_time_zone(n.business_id))
    from messaging.notifications n
   where n.id = notice_facts.notification and n.user_id = auth.uid()
     and n.business_id = any (platform.my_business_ids())
$$;

-- As in 20270102003000, plus `job_change`.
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
                          'job', f.facts,
                          'job_change', p.job_change)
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

revoke all on function jobs.change_for_tech(uuid, uuid, uuid)
  from public, anon, authenticated, service_role;
