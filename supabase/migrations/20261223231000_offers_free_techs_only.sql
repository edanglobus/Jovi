-- B501: send offers to free techs only. A 4th argument `only_who` skips techs and says why, in
-- place of refusing the whole list. From the body in 20261220223000 (B309).
-- Spec: agent-os/specs/2026-12-23-1120-offers-free-techs-only

-- only_who: null = as before, one listed tech who can't get an offer refuses the send.
-- 'free' = techs who take offers and have no other job then. 'taking_offers' = busy ones too.
-- No default: with one, a 3-argument call would fit both functions.
create function dispatch.send_offers(business uuid, job uuid, techs uuid[], only_who text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  accepters uuid[];
  unavailable uuid[];
  targets uuid[];
  bad jsonb;
  skipped jsonb := '[]';
  sees_all boolean;
begin
  if not platform.can(send_offers.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can send offers'
      using errcode = 'insufficient_privilege';
  end if;
  if only_who not in ('free', 'taking_offers') then
    raise exception 'only_who must be free or taking_offers' using errcode = 'invalid_parameter_value';
  end if;
  current := jobs.dispatch_view(send_offers.business, send_offers.job);
  if current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current ->> 'status' not in ('new', 'offered') then
    return jsonb_build_object('outcome', 'not_open');
  end if;

  accepters := identity.accepter_ids(send_offers.business);
  -- A row of a tech who lost job.accept may stay; it is harmless, accepters filters them out.
  unavailable := array(select a.tech_id from dispatch.availability a
                        where a.business_id = send_offers.business and not a.available);
  if only_who is not null then
    -- Who takes no offers is job.view_all's to read (B149). Someone the caller listed is told
    -- anyway, as the refusal without only_who tells it too.
    sees_all := platform.can(send_offers.business, 'job.view_all');
    with wanted as (
      select distinct t as tech_id from unnest(coalesce(techs, accepters)) t
       where techs is not null or t <> auth.uid()
    ), judged as (
      select w.tech_id, case
          when not (w.tech_id = any (accepters)) then 'not_a_tech'
          when o.answer <> 'taken' then 'answered'
          when only_who = 'free' and cardinality(jobs.tech_busy_job_ids(
                 send_offers.business, w.tech_id, send_offers.job)) > 0 then 'busy'
          when w.tech_id = any (unavailable) then 'unavailable'
        end as reason
        from wanted w
        left join dispatch.job_offers o on o.job_id = send_offers.job and o.tech_id = w.tech_id
    )
    select coalesce(array_agg(g.tech_id) filter (where g.reason is null), '{}'),
           coalesce(jsonb_agg(jsonb_build_object('tech_id', g.tech_id, 'reason', g.reason)
                              order by g.tech_id)
                    filter (where g.reason is not null
                              and (g.reason <> 'unavailable' or techs is not null or sees_all)), '[]')
      into targets, skipped
      from judged g;
  elsif techs is null then
    targets := array(select t from unnest(accepters) t
                      where t <> auth.uid() and not (t = any (unavailable)));
  else
    select jsonb_agg(t order by n) into bad
      from unnest(techs) with ordinality u(t, n) where not (t = any (accepters));
    if bad is not null then
      return jsonb_build_object('outcome', 'bad_techs', 'tech_ids', bad);
    end if;
    select jsonb_agg(t order by n) into bad
      from unnest(techs) with ordinality u(t, n) where t = any (unavailable);
    if bad is not null then
      return jsonb_build_object('outcome', 'unavailable', 'tech_ids', bad);
    end if;
    targets := array(select distinct t from unnest(techs) t);
  end if;
  if cardinality(targets) = 0 then
    return jsonb_build_object('outcome', 'no_techs');
  end if;

  insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by)
    select send_offers.business, send_offers.job, t, auth.uid() from unnest(targets) t
    on conflict (job_id, tech_id) do update
      set answer = null, answered_at = null, sent_at = clock_timestamp(), sent_by = excluded.sent_by
      where dispatch.job_offers.answer = 'taken'
         -- A listed tech who holds an open offer gets it again: a new sent_at makes
         -- messaging.notify_offers push once more (one notification per sending, B115).
         -- Not within 1 minute of the last sending, so Resend cannot push one tech again and
         -- again (B309). on conflict locks the row, so two resends at once push only once.
         or (send_offers.techs is not null and dispatch.job_offers.answer is null
             and dispatch.job_offers.sent_at <= clock_timestamp() - interval '1 minute');
  return jsonb_build_object('outcome', 'sent', 'job', jobs.mark_offered(send_offers.job),
    'offers', dispatch.offers_of(send_offers.job),
    'asked_tech_ids', (select coalesce(jsonb_agg(o.tech_id order by o.tech_id), '[]')
                         from dispatch.job_offers o
                        where o.job_id = send_offers.job and o.answer is null
                          and o.tech_id = any (targets)),
    'skipped', skipped);
end
$$;

-- The API version that runs during the deploy calls this one.
create or replace function dispatch.send_offers(business uuid, job uuid, techs uuid[]) returns jsonb
language sql security definer set search_path = '' as $$
  select dispatch.send_offers(send_offers.business, send_offers.job, send_offers.techs, null)
$$;

revoke execute on function dispatch.send_offers(uuid, uuid, uuid[], text)
  from public, anon, authenticated, service_role;
grant execute on function dispatch.send_offers(uuid, uuid, uuid[], text) to jovi_api;
