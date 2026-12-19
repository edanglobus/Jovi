-- B257: "Job no longer available" (offer_canceled) has no switch of its own; the tech's
-- "Job changed or canceled" (job_changed) switch decides it (Edan, 2026-12-18; from B219).
-- Spec: agent-os/specs/2026-12-18-2115-offer-canceled-switch

-- The category whose switch decides this one. Same map as notificationSwitchOf in @jovi/shared.
create function messaging.switch_of(category text) returns text
language sql immutable set search_path = '' as $$
  select case switch_of.category when 'offer_canceled' then 'job_changed' else switch_of.category end
$$;

revoke execute on function messaging.switch_of(text)
  from public, anon, authenticated, service_role, jovi_api;
-- CHECK constraints run it as the writing role (like messaging.is_category).
grant execute on function messaging.switch_of(text) to service_role;

-- Saved offer_canceled choices never decide anything now (the app showed that switch for less
-- than a day). Removed so the check below holds for every row. Data change noted in the PR.
delete from messaging.settings s where messaging.switch_of(s.category) <> s.category;

-- Only a category with its own switch can be saved. Added not valid; validated in
-- 20261218211600 (standards/database/migrations.md).
alter table messaging.settings add constraint settings_own_switch
  check (messaging.switch_of(category) = category) not valid;

-- Same function as 20261215102500, except the setting read is the one of switch_of(category).
-- Every sender goes through here. Reads the setting in the same statement that writes, so a
-- category turned off stops at once (job_offer is always on). Answers the row, or null when the
-- category is off. Granted to no one: senders are definer functions that decide who gets what
-- from the data, never from the caller.
create or replace function messaging.record(business uuid, recipient uuid, category text, job uuid)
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
                        and s.category = messaging.switch_of(record.category)), true)
    on conflict do nothing
    returning * into saved;
  return saved;
end
$$;
