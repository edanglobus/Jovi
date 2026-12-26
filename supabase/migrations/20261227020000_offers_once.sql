-- The answer to a repeated send offers (B698): the API keeps the Idempotency-Key, so a second try
-- with the same key writes nothing and reads here how things are now.
-- Spec: agent-os/specs/2026-12-26-0520-offers-once

-- `techs` is what the caller listed, `asked` and `skipped` are what the first send answered. Needs
-- job.assign now. Answers {outcome}: sent {job, offers, asked_tech_ids, skipped} | not_found.
create function dispatch.send_offers_again(
  business uuid, job uuid, techs uuid[], asked uuid[], skipped jsonb
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  answer jsonb;
  sees_all boolean := platform.can(send_offers_again.business, 'job.view_all');
begin
  if not platform.can(send_offers_again.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can send offers'
      using errcode = 'insufficient_privilege';
  end if;
  select jobs.job_answer(j) into answer
    from jobs.jobs j
   where j.id = send_offers_again.job and j.business_id = send_offers_again.business
     and j.deleted_at is null;
  if answer is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'sent', 'job', answer,
    'offers', dispatch.offers_of(send_offers_again.job),
    'asked_tech_ids', (select coalesce(jsonb_agg(o.tech_id order by o.tech_id), '[]')
                         from dispatch.job_offers o
                        where o.job_id = send_offers_again.job and o.answer is null
                          and o.tech_id = any (send_offers_again.asked)),
    -- Who takes no offers is job.view_all's to read, as in send_offers (B149).
    'skipped', (select coalesce(jsonb_agg(s.one order by s.one ->> 'tech_id'), '[]')
                  from jsonb_array_elements(send_offers_again.skipped) s(one)
                 where s.one ->> 'reason' <> 'unavailable'
                    or send_offers_again.techs is not null or sees_all));
end
$$;

revoke execute on function dispatch.send_offers_again(uuid, uuid, uuid[], uuid[], jsonb)
  from public, anon, authenticated, service_role;
grant execute on function dispatch.send_offers_again(uuid, uuid, uuid[], uuid[], jsonb) to jovi_api;
