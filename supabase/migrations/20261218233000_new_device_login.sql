-- B262 (Edan, 2026-12-18): a login from a device the person has not used before sends them a
-- notice. The login log keeps only an HMAC of the app's random per-install id.
-- Spec: agent-os/specs/2026-12-18-2330-new-device-login

-- Additive and nullable: older rows and logins with no device id stay null. The check is added
-- not valid and validated in 20261218233100 (standards/database/migrations.md).
alter table audit.login_events add column device_hmac text;
alter table audit.login_events add constraint login_events_device_hmac
  check (device_hmac ~ '^[0-9a-f]{64}$') not valid;

-- Same list as notificationCategories in @jovi/shared (20261218190100 plus new_device_login).
create or replace function messaging.is_category(category text) returns boolean
language sql immutable set search_path = '' as $$
  select is_category.category in ('job_offer', 'job_reminder', 'job_changed', 'week_closed',
    'fix_answered', 'offer_canceled', 'job_taken', 'job_not_taken', 'job_handed_back',
    'fix_requested', 'job_closed', 'job_stuck', 'evening_summary', 'new_device_login')
$$;

-- Same function as 20261218211500, except new_device_login is always on too (a security notice
-- has no switch, so a saved choice never stops it).
create or replace function messaging.record(business uuid, recipient uuid, category text, job uuid)
returns messaging.notifications
language plpgsql security definer set search_path = '' as $$
declare
  saved messaging.notifications;
begin
  insert into messaging.notifications (business_id, user_id, category, job_id)
    select record.business, record.recipient, record.category, record.job
     where record.category in ('job_offer', 'new_device_login')
        or coalesce((select s.enabled from messaging.settings s
                      where s.business_id = record.business and s.user_id = record.recipient
                        and s.category = messaging.switch_of(record.category)), true)
    on conflict do nothing
    returning * into saved;
  return saved;
end
$$;

-- The person's first live business (oldest active membership), with the same rules as
-- platform.my_business_ids, so the center shows a row written there. Null for no business.
-- Granted to no one.
create function identity.first_business_of(person uuid) returns uuid
language sql stable set search_path = '' as $$
  select m.business_id
    from identity.memberships m
    join identity.businesses b on b.id = m.business_id and b.deleted_at is null
    join identity.roles r on r.business_id = m.business_id and r.id = m.role_id and r.deleted_at is null
    join identity.users u on u.id = m.user_id and u.deleted_at is null
   where m.user_id = first_business_of.person
     and m.active
     and m.deleted_at is null
   order by m.created_at, m.business_id
   limit 1
$$;

-- One new_device_login to the person, in their first business (the center lists every business,
-- so one row, not one per business), and its NotificationSaved outbox row. Quiet hours never
-- hold it (security). Answers how many were written. Granted to no one: only
-- audit.record_login calls it.
create function messaging.notify_new_device_login(person uuid) returns integer
language plpgsql set search_path = '' as $$
declare
  business uuid := identity.first_business_of(notify_new_device_login.person);
  saved messaging.notifications;
begin
  if business is null then
    return 0;
  end if;
  saved := messaging.record(business, notify_new_device_login.person, 'new_device_login', null);
  if saved.id is null then
    return 0;
  end if;
  return messaging.queue_pushes(jsonb_build_object('notifications', jsonb_build_array(
    messaging.notification_answer(saved) || jsonb_build_object('push', true))));
end
$$;

-- B229's write door with the device. New device: the login has a device, the person logged in
-- with a device before, and never with this one. The first login with a device is not new
-- (first-ever login, or earlier logins with no device). One person's logins run one at a time,
-- so two logins from one new device send one notice. The B229 two-argument door stays for a
-- running older API.
create function audit.record_login(user_id uuid, method text, device_hmac text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  is_new boolean := false;
begin
  perform pg_advisory_xact_lock(hashtextextended('audit.record_login:' || record_login.user_id::text, 0));
  if record_login.device_hmac is not null then
    is_new := exists (select 1 from audit.login_events e
                       where e.user_id = record_login.user_id and e.device_hmac is not null)
              and not exists (select 1 from audit.login_events e
                               where e.user_id = record_login.user_id
                                 and e.device_hmac = record_login.device_hmac);
  end if;
  insert into audit.login_events (user_id, method, device_hmac)
  values (record_login.user_id, record_login.method, record_login.device_hmac);
  if is_new then
    perform messaging.notify_new_device_login(record_login.user_id);
  end if;
end
$$;

revoke execute on function identity.first_business_of(uuid)
  from public, anon, authenticated, service_role, jovi_api;
revoke execute on function messaging.notify_new_device_login(uuid)
  from public, anon, authenticated, service_role, jovi_api;
revoke execute on function audit.record_login(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function audit.record_login(uuid, text, text) to jovi_api;
