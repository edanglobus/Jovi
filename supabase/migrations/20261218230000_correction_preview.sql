-- B240: the owner's correction preview on the web job drawer reads a done job's money.
-- Spec: agent-os/specs/2026-12-18-2300-web-owner-correction

-- A done job's saved money and what a correction splits again (percent, payer, part lines), for
-- someone who may correct it. Same checks as jobs.correct_check (live action, same business, not
-- deleted, done) but no row lock and no week lock: a preview asked while the owner types never
-- queues behind a close, a correction or a settle-up. The correction itself locks and checks
-- again. Answers {outcome}: ready {amount_cents, tech_share_cents, business_share_cents,
-- tech_percent, paid_to, parts[{cost_cents, paid_by}]} | not_found | illegal.
create function jobs.correction_peek(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved jobs.jobs;
begin
  if not platform.can(correction_peek.business, 'job.change_amount_after_close') then
    raise exception 'only someone who changes amounts after close can preview a correction'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from jobs.jobs j
   where j.id = correction_peek.job and j.business_id = correction_peek.business
     and j.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if saved.status <> 'done' then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object(
    'outcome', 'ready', 'amount_cents', saved.amount_cents,
    'tech_share_cents', saved.tech_share_cents, 'business_share_cents', saved.business_share_cents,
    'tech_percent', saved.tech_percent, 'paid_to', saved.paid_to,
    'parts', coalesce((select jsonb_agg(jsonb_build_object('cost_cents', p.cost_cents,
                                                           'paid_by', p.paid_by) order by p.line)
                         from jobs.job_parts p where p.job_id = saved.id), '[]'));
end
$$;

revoke execute on function jobs.correction_peek(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function jobs.correction_peek(uuid, uuid) to jovi_api;
