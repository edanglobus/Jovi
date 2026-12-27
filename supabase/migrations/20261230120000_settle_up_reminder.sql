-- B809: on the business's settle-up day at 17:00 its time, who may settle up is reminded of the techs'
-- open balances (Edan, 2026-12-26). pg_cron plans one 'messaging.settle_up_reminder' queue item; the
-- API's handler runs messaging.settle_up_reminder and pushes the words (ADR 0018, as B294).
-- Functions and one cron job, no table.
-- Spec: agent-os/specs/2026-12-26-2340-settle-up-day-reminder

-- As 20261224080000, plus settle_up_day.
create or replace function messaging.is_category(category text) returns boolean
language sql immutable set search_path = '' as $$
  select is_category.category in ('job_offer', 'job_reminder', 'job_changed', 'week_closed',
    'fix_answered', 'offer_canceled', 'job_taken', 'job_not_taken', 'job_handed_back',
    'fix_requested', 'job_closed', 'job_stuck', 'job_added', 'invoice_email_failed',
    'estimate_email_failed', 'evening_summary', 'settle_up_day', 'estimate_approved',
    'estimate_declined', 'new_device_login', 'export_ready')
$$;

-- Door for messaging: every live business with its time zone and settle-up weekday, 0 Sunday to 6.
create function identity.settle_up_days() returns table (business_id uuid, time_zone text, weekday integer)
language sql stable set search_path = '' as $$
  select b.id, b.time_zone, b.settle_up_weekday::integer from identity.businesses b where b.deleted_at is null
$$;

-- One item for 17:00 local, planned from 14:00 on the day itself: a few tries for the hourly job, and so
-- close that a changed day or time zone moves nothing (the send checks the day again). No requester and no
-- platform.queue_kinds row, so no caller can add one (B174). Only the owner (the cron job) runs it.
create function messaging.plan_settle_up_reminders() returns integer
language sql set search_path = '' as $$
  with added as (
    insert into platform.queue (business_id, kind, payload, run_at)
    select d.business_id, 'messaging.settle_up_reminder', jsonb_build_object('day', l.at::date),
           (l.at::date + time '17:00') at time zone d.time_zone
      from identity.settle_up_days() d
      cross join lateral (select now() at time zone d.time_zone as at) l
     where extract(dow from l.at)::integer = d.weekday
       and l.at::time >= time '14:00' and l.at::time < time '17:00'
       and not exists (
         select 1 from platform.queue q
          where q.business_id = d.business_id and q.kind = 'messaging.settle_up_reminder'
            and q.payload ->> 'day' = l.at::date::text)
    returning 1
  )
  select count(*)::integer from added
$$;

select cron.schedule('plan-settle-up-reminders', '52 * * * *', 'select messaging.plan_settle_up_reminders()');

-- Run by the queue worker with no caller: jovi_api calls it from db.asSystem only (rls.md). One
-- settle_up_day row for each active holder of both rights, when a balance other than their own is open and
-- their switch is on. Safe to repeat: a person told on this local day is not told again. Answers the
-- balances for the push words; the API leaves out the reader's own.
create function messaging.settle_up_reminder(business uuid, day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  zone text := identity.business_time_zone(settle_up_reminder.business);
  day_start timestamptz := settle_up_reminder.day::timestamp at time zone zone;
  owed jsonb;
  holder uuid;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  if auth.uid() is not null then
    raise exception 'no caller here' using errcode = '42501';
  end if;
  if settle_up_reminder.day is distinct from (now() at time zone zone)::date then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_today');
  end if;
  if identity.settle_up_weekday(settle_up_reminder.business)
     is distinct from extract(dow from settle_up_reminder.day)::integer then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'day_changed');
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'tech_id', b.tech_id, 'tech_name', b.tech_name, 'balance_cents', b.balance_cents)
           order by b.tech_id), '[]')
    into owed from ledger.open_balances(settle_up_reminder.business) b;
  for holder in
    select h.id from unnest(identity.permission_holder_ids(settle_up_reminder.business, 'settlement.manage')) h(id)
     where h.id = any (identity.permission_holder_ids(settle_up_reminder.business, 'balance.view_all'))
       and exists (select 1 from jsonb_array_elements(owed) b where (b ->> 'tech_id')::uuid <> h.id)
       and not exists (select 1 from messaging.notifications n
                        where n.user_id = h.id and n.business_id = settle_up_reminder.business
                          and n.category = 'settle_up_day' and n.created_at >= day_start)
  loop
    saved := messaging.record(settle_up_reminder.business, holder, 'settle_up_day', null);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return jsonb_build_object(
    'outcome', 'ok',
    'businessName', identity.business_name(settle_up_reminder.business),
    -- Nobody told: no name or amount leaves the database.
    'balances', case when made = '[]' then made else owed end,
    'notifications', made);
end
$$;

revoke execute on function identity.settle_up_days(), messaging.plan_settle_up_reminders(),
  messaging.settle_up_reminder(uuid, date)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function messaging.settle_up_reminder(uuid, date) to jovi_api;
