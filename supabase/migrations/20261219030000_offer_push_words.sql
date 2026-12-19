-- B208: the offer push shows the job type, the general area (city, else ZIP) and urgency (F2).
-- messaging.notify_offers also answers `words` for the push text. No table change.
-- Spec: agent-os/specs/2026-12-18-2232-offer-push-area

-- Same as 20261215102500_hand_back, plus `words`: {job_type, area, urgent}, or null when the job
-- is gone. Only these leave the database before accept: never street, unit, point, customer or
-- notes. Read after the rows are saved, so the advisory lock is still taken before the job row.
create or replace function messaging.notify_offers(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  tech uuid;
  saved messaging.notifications;
  made jsonb := '[]';
  current jsonb;
  place jsonb;
begin
  if not platform.can(notify_offers.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can notify offers'
      using errcode = 'insufficient_privilege';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('messaging.notify_offers:' || notify_offers.job, 0));
  foreach tech in array dispatch.open_offer_tech_ids(notify_offers.business, notify_offers.job) loop
    continue when exists (
      select 1 from messaging.notifications n
       where n.job_id = notify_offers.job and n.user_id = tech and n.category = 'job_offer'
         and n.created_at >= dispatch.open_offer_sent_at(notify_offers.business, notify_offers.job, tech));
    saved := messaging.record(notify_offers.business, tech, 'job_offer', notify_offers.job);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  current := jobs.dispatch_view(notify_offers.business, notify_offers.job);
  place := jobs.offer_place(notify_offers.business, notify_offers.job);
  return jsonb_build_object('outcome', 'ok', 'notifications', made, 'words',
    case when current is not null then jsonb_build_object(
      'job_type', current #>> '{job_type,name}',
      'area', coalesce(place ->> 'city', place ->> 'postal_code'),
      'urgent', (current ->> 'urgent')::boolean)
    end);
end
$$;
