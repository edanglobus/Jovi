-- B294: evening summary push at 19:00 business time, owner only (Edan on #449). pg_cron plans
-- one 'messaging.evening_summary' queue item per live business each hour for its next 19:00;
-- the API's handler runs messaging.evening_summary and pushes the words (ADR 0018).
-- Spec: agent-os/specs/2026-12-20-1800-evening-summary

-- Door of jobs: the day's facts up to `at`, the day being `at`'s date in the business time zone
-- (as jobs.board_at). Open is the board's "Open now" rule; stuck is on the way 60 minutes or
-- more (B14). Counts and cents only. Granted to no one.
create function jobs.day_summary(business uuid, at timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  zone text := identity.business_time_zone(day_summary.business);
  day date := (day_summary.at at time zone zone)::date;
  day_start timestamptz := day::timestamp at time zone zone;
  day_end timestamptz := (day + 1)::timestamp at time zone zone;
  stuck_after constant interval := interval '60 minutes'; -- on the way this long is stuck (B14)
begin
  return jsonb_build_object(
    'day', day,
    'jobs_done', (select count(*)::int from jobs.jobs j
                   where j.business_id = day_summary.business and j.deleted_at is null
                     and j.status = 'done' and j.closed_at >= day_start
                     and j.closed_at < day_end and j.closed_at <= day_summary.at),
    'money_in', (select coalesce(jsonb_agg(jsonb_build_object('method', m.method, 'cents', m.cents)
                                           -- Must match paymentMethods in
                                           -- packages/shared/src/contract/jobs.ts.
                                           order by array_position(
                                             array['cash', 'card', 'check', 'zelle', 'venmo'],
                                             m.method)), '[]')
                   from (select j.payment_method as method, sum(j.amount_cents)::bigint as cents
                           from jobs.jobs j
                          where j.business_id = day_summary.business and j.deleted_at is null
                            and j.status = 'done' and j.closed_at >= day_start
                            and j.closed_at < day_end and j.closed_at <= day_summary.at
                            and j.payment_method is not null and j.amount_cents is not null
                          group by j.payment_method) m),
    'open', (select count(*)::int from jobs.jobs j
              where j.business_id = day_summary.business and j.deleted_at is null
                and j.status not in ('done', 'canceled')
                and (j.scheduled_at is null or j.scheduled_at <= day_summary.at)),
    'stuck', (select count(*)::int from jobs.jobs j
               where j.business_id = day_summary.business and j.deleted_at is null
                 and j.status = 'on_the_way'
                 and (j.scheduled_at is null or j.scheduled_at <= day_summary.at)
                 and j.status_changed_at <= day_summary.at - stuck_after));
end
$$;

-- For each live business: one item for the local day of its next 19:00, run at that 19:00 in
-- its time zone (DST safe), unless the business has an item for that day in any state. A
-- waiting item never claimed and not yet due follows a time zone change. System work: no
-- requester, and the kind has no platform.queue_kinds row (B174). Answers rows added. Not
-- security definer: only the owner (the cron job) runs it.
create function messaging.plan_evening_summaries() returns integer
language sql set search_path = '' as $$
  with send as (
    select time '19:00' as at -- local send time Edan chose on #449
  ),
  plan as (
    select p.id as business_id, p.day, (p.day + send.at) at time zone p.time_zone as run_at
      from (select b.id, b.time_zone,
                   case when (now() at time zone b.time_zone)::time < send.at
                        then (now() at time zone b.time_zone)::date
                        else (now() at time zone b.time_zone)::date + 1 end as day
              from identity.businesses b, send
             where b.deleted_at is null) p, send
  ),
  moved as (
    update platform.queue q set run_at = p.run_at
      from plan p
     where q.business_id = p.business_id and q.kind = 'messaging.evening_summary'
       and q.payload ->> 'day' = p.day::text
       and q.state = 'waiting' and q.tries = 0 and q.run_at > now() and q.run_at <> p.run_at
    returning 1
  ),
  added as (
    insert into platform.queue (business_id, kind, payload, run_at)
    select p.business_id, 'messaging.evening_summary', jsonb_build_object('day', p.day), p.run_at
      from plan p
     where not exists (
       select 1 from platform.queue q
        where q.business_id = p.business_id and q.kind = 'messaging.evening_summary'
          and q.payload ->> 'day' = p.day::text)
    returning 1
  )
  select count(*)::integer from added
$$;

-- Hourly at minute 47 (free: every minute, */10, 5-55/10, 17 and 41 are taken). cron.schedule
-- replaces a job of the same name, so one job stays.
select cron.schedule(
  'plan-evening-summaries',
  '47 * * * *',
  'select messaging.plan_evening_summaries()'
);

-- Run by the queue worker with no caller: jovi_api calls it from db.asSystem only (rls.md).
-- Skips a business gone (not_found), a day already sent (already_sent), a local day already
-- over (too_late) and a local day not yet begun (not_due, not marked sent). Else marks the day sent and writes one evening_summary center row to each
-- active analytics.view_all holder with the category on (owner only, by action). Facts count up
-- to now. The API pushes the words (quiet hours hold the push). Safe to repeat.
create function messaging.evening_summary(business uuid, day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  zone text;
  marked uuid;
  holder uuid;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  select b.time_zone into zone from identity.businesses b
   where b.id = evening_summary.business and b.deleted_at is null;
  if zone is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_found');
  end if;
  if exists (select 1 from messaging.evening_summaries s
              where s.business_id = evening_summary.business and s.day = evening_summary.day) then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'already_sent');
  end if;
  if evening_summary.day < (now() at time zone zone)::date then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'too_late');
  end if;
  -- A future day would send today's facts early and block that day's real run.
  if evening_summary.day > (now() at time zone zone)::date then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_due');
  end if;
  insert into messaging.evening_summaries (business_id, day)
  values (evening_summary.business, evening_summary.day)
  on conflict on constraint evening_summaries_one do nothing
  returning id into marked;
  if marked is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'already_sent');
  end if;
  foreach holder in array identity.permission_holder_ids(evening_summary.business, 'analytics.view_all') loop
    saved := messaging.record(evening_summary.business, holder, 'evening_summary', null);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return jsonb_build_object(
    'outcome', 'ok',
    'businessName', identity.business_name(evening_summary.business),
    'summary', jobs.day_summary(evening_summary.business, now()),
    'notifications', made);
end
$$;

revoke execute on function jobs.day_summary(uuid, timestamptz),
  messaging.plan_evening_summaries(), messaging.evening_summary(uuid, date)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function messaging.evening_summary(uuid, date) to jovi_api;
