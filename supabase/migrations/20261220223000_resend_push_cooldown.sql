-- B309: Resend cooldown (PR #524 security review). A listed tech whose open offer was sent
-- less than 1 minute ago keeps it as it is (same sent_at and sent_by), so no new push; the
-- outcome stays sent. Other listed techs are not held back. Same signature, so grants stay.
-- Spec: agent-os/specs/2026-12-20-2230-resend-push-cooldown

create or replace function dispatch.send_offers(business uuid, job uuid, techs uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  accepters uuid[];
  unavailable uuid[];
  targets uuid[];
  bad jsonb;
begin
  if not platform.can(send_offers.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can send offers'
      using errcode = 'insufficient_privilege';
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
  if techs is null then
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
    'offers', dispatch.offers_of(send_offers.job));
end
$$;
