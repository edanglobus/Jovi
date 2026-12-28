-- B898: an offer says the price and what the tech keeps, and Take it can be undone for 30 seconds.
-- Spec: agent-os/specs/2026-12-28-1400-servlex-look
-- Functions only. The API version before this one drops the new key.

-- Door for dispatch: the price of an offered job and this tech's own percents. The API splits it with the close's rule.
-- With no price: the middle half of what the last 20 done jobs of this type cost, in a year, from 5 jobs on.
-- Never another tech's percent. The API rounds the range, so it is no single job's price. Granted to no one.
create function jobs.offer_money(business uuid, job uuid, tech uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
           'price_cents', j.quoted_price_cents, 'tax_basis_points', j.tax_basis_points,
           'parts_cents', (select coalesce(sum(p.cost_cents), 0) from jobs.job_parts p
                            where p.business_id = j.business_id and p.job_id = j.id),
           'job_percent', j.job_percent, 'job_type_percent', jobs.job_type_percent(j.business_id, j.job_type_id),
           'usual', case when j.quoted_price_cents is null then u.usual end)
         || identity.split_percents(j.business_id, offer_money.tech)
    from jobs.jobs j
    left join lateral (
      select jsonb_build_object(
               'from_cents', round(percentile_cont(0.25) within group (order by d.amount_cents))::bigint,
               'to_cents', round(percentile_cont(0.75) within group (order by d.amount_cents))::bigint) as usual
        -- 20 of each version of the type first, so each is a short read of jobs_done_by_type.
        from (select r.amount_cents
                from jobs.job_types t
                join jobs.job_types rt on rt.business_id = t.business_id and rt.key = t.key
                cross join lateral (
                  select p.amount_cents, p.closed_at from jobs.jobs p
                   where p.business_id = rt.business_id and p.job_type_id = rt.id and p.status = 'done'
                     and p.deleted_at is null and p.closed_at >= now() - interval '1 year'
                   order by p.closed_at desc limit 20) r
               where j.quoted_price_cents is null and t.business_id = j.business_id and t.id = j.job_type_id
               order by r.closed_at desc limit 20) d
      having count(*) >= 5) u on true
   where j.id = offer_money.job and j.business_id = offer_money.business and j.deleted_at is null
$$;

revoke execute on function jobs.offer_money(uuid, uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- Door for dispatch: did this person take the job themselves, at or after this moment? An assign by the office leaves
-- the same offer answer, but its event is the office's (someone who gives a job to themselves can undo that). Granted to no one.
create function jobs.took_job(business uuid, job uuid, person uuid, since timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from jobs.job_events e
                  where e.business_id = took_job.business and e.job_id = took_job.job and e.to_status = 'accepted'
                    and e.user_id = took_job.person and e.occurred_at >= took_job.since)
$$;

revoke execute on function jobs.took_job(uuid, uuid, uuid, timestamptz)
  from public, anon, authenticated, service_role, jovi_api;

-- As 20261222210000, plus `money`, only while the offer is open. Never the address, notes, custom fields or customer.
create or replace function dispatch.offer_card(mine dispatch.job_offers) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
           'job_id', mine.job_id, 'business_id', mine.business_id, 'job_type', j.seen -> 'job_type',
           'urgent', j.seen -> 'urgent', 'scheduled_at', j.seen -> 'scheduled_at',
           'sent_at', mine.sent_at, 'state', coalesce(mine.answer, 'open'),
           'area', coalesce(p.place ->> 'city', p.place ->> 'postal_code'),
           'money', case when mine.answer is null
                         then jobs.offer_money(mine.business_id, mine.job_id, mine.tech_id) end)
    from (select jobs.offer_job(mine.business_id, mine.job_id) as seen) j
    cross join (select case when mine.answer is null
                            then jobs.offer_place(mine.business_id, mine.job_id) end as place) p
   where j.seen is not null
$$;

-- Undo right after Take it: the job is offered again, to this tech and to everyone whose offer this accept closed and
-- who can still take jobs. Until 30 seconds after the accept (the app shows Undo for 5), and only while the tech has
-- not set off. The office was told it was taken, so it is told it is not. Lock order: job, then offers.
-- Answers {outcome}: undone {offer} (again for an offer that is open already) | too_late | not_found.
create function dispatch.undo_accept(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  mine dispatch.job_offers := dispatch.my_offer(undo_accept.business, undo_accept.job);
begin
  if mine.id is null or coalesce(mine.answer, 'accepted') <> 'accepted'
     or (mine.answer = 'accepted'
         and not jobs.took_job(undo_accept.business, undo_accept.job, me, mine.answered_at)) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if mine.answer = 'accepted' then
    if mine.answered_at < now() - interval '30 seconds'
       or jobs.take_back(undo_accept.job, me, array['accepted']) is null then
      return jsonb_build_object('outcome', 'too_late');
    end if;
    perform jobs.mark_offered(undo_accept.job);
    -- The accept closed them in its one statement, so they carry its moment.
    update dispatch.job_offers o set answer = null, answered_at = null
     where o.business_id = undo_accept.business and o.job_id = undo_accept.job
       and (o.id = mine.id
            or (o.answer = 'taken' and o.answered_at = mine.answered_at
                and o.tech_id = any (identity.accepter_ids(undo_accept.business))));
    perform messaging.notify_hand_back(undo_accept.business, undo_accept.job, me);
  end if;
  return (select jsonb_build_object('outcome', 'undone', 'offer', dispatch.offer_card(o))
            from dispatch.job_offers o where o.id = mine.id);
end
$$;

revoke execute on function dispatch.undo_accept(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function dispatch.undo_accept(uuid, uuid) to jovi_api;
