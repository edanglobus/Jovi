-- Unanswered offer alert (F2, B22): an offered job nobody took in time alerts the owner.
-- Spec: agent-os/specs/2026-12-14-1830-offer-alert

-- Once per job per person, like the offer one: two sweeps at once can never alert twice.
create unique index notifications_one_not_taken on messaging.notifications (job_id, user_id)
  where category = 'job_not_taken';

-- Identity door for messaging: active members whose role holds the action. Granted to no one:
-- only definer functions call it.
create function identity.permission_holder_ids(business uuid, permission text) returns uuid[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(m.user_id order by m.user_id), '{}')
    from identity.memberships m
    join identity.businesses b on b.id = m.business_id and b.deleted_at is null
    join identity.roles r on r.business_id = m.business_id and r.id = m.role_id and r.deleted_at is null
    join identity.users u on u.id = m.user_id and u.deleted_at is null
    join identity.role_permissions rp
      on rp.business_id = m.business_id and rp.role_id = m.role_id and rp.deleted_at is null
         and rp.permission_key = permission_holder_ids.permission
   where m.business_id = permission_holder_ids.business and m.active and m.deleted_at is null
$$;

-- Sweep, run by a timer in the API (no person, so no caller check; only jovi_api may run it).
-- A job still `offered` whose newest offer was sent `waited_minutes` ago or more alerts each
-- active member who may assign jobs, once. A declined offer is not an answer: the job is still
-- not taken. This and `db.asSystem` are the only door that needs no person: a new jovi_api grant
-- of this kind needs a review. The limit is capped at 1000 and counts alerts, so a job whose owners turned the category off never fills
-- the batch. Answers {outcome: ok, notifications} with the new rows only.
create function messaging.alert_unanswered_offers(waited_minutes integer, max_rows integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  pair record;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  for pair in
    select j.business_id, j.id as job_id, holder
      from jobs.jobs j
      join lateral (select max(o.sent_at) as newest from dispatch.job_offers o
                     where o.job_id = j.id) last_offer on true
      cross join lateral unnest(identity.permission_holder_ids(j.business_id, 'job.assign')) holder
     where j.status = 'offered' and j.deleted_at is null
       and last_offer.newest <= now() - make_interval(mins => alert_unanswered_offers.waited_minutes)
       and coalesce((select s.enabled from messaging.settings s
                      where s.business_id = j.business_id and s.user_id = holder
                        and s.category = 'job_not_taken'), true)
       and not exists (select 1 from messaging.notifications n
                        where n.job_id = j.id and n.user_id = holder
                          and n.category = 'job_not_taken')
     order by last_offer.newest, j.id, holder
     limit least(greatest(alert_unanswered_offers.max_rows, 0), 1000)
  loop
    saved := messaging.record(pair.business_id, pair.holder, 'job_not_taken', pair.job_id);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.notification_answer(saved));
    end if;
  end loop;
  return jsonb_build_object('outcome', 'ok', 'notifications', made);
end
$$;

revoke execute on function identity.permission_holder_ids(uuid, text),
  messaging.alert_unanswered_offers(integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function messaging.alert_unanswered_offers(integer, integer) to jovi_api;
