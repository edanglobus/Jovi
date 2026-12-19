-- Notifications (F17, B21): the in-app center, category settings per business, and job offer
-- notifications. Spec: agent-os/specs/2026-12-14-0900-notifications

create schema messaging;
grant usage on schema messaging to authenticated, service_role, jovi_api;
alter default privileges in schema messaging revoke execute on functions from public;

-- Same list as notificationCategories in @jovi/shared (product spec F17).
create function messaging.is_category(category text) returns boolean
language sql immutable set search_path = '' as $$
  select is_category.category in ('job_offer', 'job_reminder', 'job_changed', 'week_closed',
    'job_taken', 'job_not_taken', 'job_closed', 'job_stuck', 'evening_summary')
$$;

-- What was sent. The center shows exactly these rows; only read_at ever changes.
create table messaging.notifications (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  user_id uuid not null references identity.users (id),
  category text not null check (messaging.is_category(category)),
  job_id uuid,
  -- clock time, so rows written in one transaction still list in order.
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz,
  foreign key (business_id, job_id) references jobs.jobs (business_id, id)
);
create index notifications_user_newest on messaging.notifications (user_id, created_at desc, id desc);
-- One offer notification per tech per job: notifying again never pushes twice.
create unique index notifications_one_offer on messaging.notifications (job_id, user_id)
  where category = 'job_offer';

-- A category a person turned off (or on again) in one business. No row = on.
create table messaging.settings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  user_id uuid not null references identity.users (id),
  category text not null check (messaging.is_category(category)),
  enabled boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint settings_one unique (business_id, user_id, category)
);

create trigger audit after insert or update or delete on messaging.notifications
  for each row execute function audit.capture_change();
create trigger audit after insert or update or delete on messaging.settings
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('messaging.notifications', 'id', false),
  ('messaging.notifications', 'business_id', false),
  ('messaging.notifications', 'user_id', false),
  ('messaging.notifications', 'category', false),
  ('messaging.notifications', 'job_id', false),
  ('messaging.notifications', 'created_at', false),
  ('messaging.notifications', 'read_at', false),
  ('messaging.settings', 'id', false),
  ('messaging.settings', 'business_id', false),
  ('messaging.settings', 'user_id', false),
  ('messaging.settings', 'category', false),
  ('messaging.settings', 'enabled', false),
  ('messaging.settings', 'created_at', false),
  ('messaging.settings', 'updated_at', false);

alter table messaging.notifications enable row level security;
alter table messaging.settings enable row level security;
grant select on messaging.notifications, messaging.settings to authenticated;
grant select, insert, update, delete on messaging.notifications, messaging.settings to service_role;
-- A person reads only their own, in businesses they are still active in.
create policy notifications_read on messaging.notifications for select to authenticated
  using (user_id = (select auth.uid())
         and business_id = any ((select platform.my_business_ids())::uuid[]));
create policy settings_read on messaging.settings for select to authenticated
  using (user_id = (select auth.uid())
         and business_id = any ((select platform.my_business_ids())::uuid[]));

-- Dispatch door for messaging (a module reads only its own tables): the techs with an open offer
-- on a job who may still accept it (an offer can outlive a membership). Granted to no one: only
-- definer functions call it.
create function dispatch.open_offer_tech_ids(business uuid, job uuid) returns uuid[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(o.tech_id order by o.tech_id), '{}')
    from dispatch.job_offers o
   where o.business_id = open_offer_tech_ids.business and o.job_id = open_offer_tech_ids.job
     and o.answer is null
     and o.tech_id = any (identity.accepter_ids(open_offer_tech_ids.business))
$$;

create function messaging.notification_answer(n messaging.notifications) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', n.id, 'business_id', n.business_id, 'user_id', n.user_id,
                            'category', n.category, 'job_id', n.job_id,
                            'created_at', n.created_at, 'read_at', n.read_at)
$$;

-- Every sender goes through here. Reads the setting in the same statement that writes, so a
-- category turned off stops at once (job_offer is always on). Answers the row, or null when the
-- category is off or this offer was notified already. Granted to no one: senders are definer
-- functions that decide who gets what from the data, never from the caller.
create function messaging.record(business uuid, recipient uuid, category text, job uuid)
returns messaging.notifications
language plpgsql security definer set search_path = '' as $$
declare
  saved messaging.notifications;
begin
  insert into messaging.notifications (business_id, user_id, category, job_id)
    select record.business, record.recipient, record.category, record.job
     where record.category = 'job_offer'
        or coalesce((select s.enabled from messaging.settings s
                      where s.business_id = record.business and s.user_id = record.recipient
                        and s.category = record.category), true)
    on conflict do nothing
    returning * into saved;
  return saved;
end
$$;

-- F17 "new job offer": a job_offer for each tech with an open offer on the job who has none yet.
-- Needs job.assign. Answers {outcome: ok, notifications} with the new rows only, so a repeat of
-- the same event pushes nothing twice.
create function messaging.notify_offers(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  tech uuid;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  if not platform.can(notify_offers.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can notify offers'
      using errcode = 'insufficient_privilege';
  end if;
  foreach tech in array dispatch.open_offer_tech_ids(notify_offers.business, notify_offers.job) loop
    saved := messaging.record(notify_offers.business, tech, 'job_offer', notify_offers.job);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.notification_answer(saved));
    end if;
  end loop;
  return jsonb_build_object('outcome', 'ok', 'notifications', made);
end
$$;

-- The caller's center, newest first, before (before_at, before_id) when given, in one business
-- or all of theirs. Answers {outcome}: ok {notifications} | not_found (a business not theirs).
create function messaging.notifications_page(business uuid, before_at timestamptz,
                                             before_id uuid, max_rows integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  mine uuid[] := platform.my_business_ids();
begin
  if notifications_page.business is not null and not (notifications_page.business = any (mine)) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'ok', 'notifications', coalesce((
    select jsonb_agg(messaging.notification_answer(p) order by p.created_at desc, p.id desc)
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

-- Marks one of the caller's notifications read; the first time stays. Answers {outcome}:
-- ok {notification} | not_found.
create function messaging.mark_read(notification uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved messaging.notifications;
begin
  update messaging.notifications n set read_at = coalesce(n.read_at, now())
   where n.id = mark_read.notification and n.user_id = auth.uid()
     and n.business_id = any (platform.my_business_ids())
  returning * into saved;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'ok', 'notification', messaging.notification_answer(saved));
end
$$;

-- The caller's saved settings in one business (the API adds the defaults). Answers {outcome}:
-- ok {settings: [{category, enabled}]} | not_found.
create function messaging.settings_of(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (settings_of.business = any (platform.my_business_ids())) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'ok', 'settings', coalesce((
    select jsonb_agg(jsonb_build_object('category', s.category, 'enabled', s.enabled)
                     order by s.category)
      from messaging.settings s
     where s.business_id = settings_of.business and s.user_id = auth.uid()), '[]'));
end
$$;

-- Turns one of the caller's categories on or off in one business. Answers {outcome}:
-- ok {enabled} | locked (job_offer) | not_found.
create function messaging.set_setting(business uuid, category text, enabled boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not (set_setting.business = any (platform.my_business_ids())) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if set_setting.category = 'job_offer' then
    return jsonb_build_object('outcome', 'locked');
  end if;
  insert into messaging.settings (business_id, user_id, category, enabled)
  values (set_setting.business, auth.uid(), set_setting.category, set_setting.enabled)
  on conflict on constraint settings_one
    do update set enabled = excluded.enabled, updated_at = now();
  return jsonb_build_object('outcome', 'ok', 'enabled', set_setting.enabled);
end
$$;

revoke execute on function messaging.is_category(text),
  messaging.notification_answer(messaging.notifications),
  messaging.record(uuid, uuid, text, uuid), messaging.notify_offers(uuid, uuid),
  messaging.notifications_page(uuid, timestamptz, uuid, integer), messaging.mark_read(uuid),
  messaging.settings_of(uuid), messaging.set_setting(uuid, text, boolean),
  dispatch.open_offer_tech_ids(uuid, uuid)
  from public, anon, authenticated, service_role;
-- CHECK constraints run it as the writing role.
grant execute on function messaging.is_category(text) to service_role;
grant execute on function messaging.notify_offers(uuid, uuid),
  messaging.notifications_page(uuid, timestamptz, uuid, integer), messaging.mark_read(uuid),
  messaging.settings_of(uuid), messaging.set_setting(uuid, text, boolean)
  to jovi_api;
