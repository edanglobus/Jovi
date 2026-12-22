-- B329: the get started checklist read from each module's data, and its Hide.
-- Each owner module answers only booleans for one business through one door granted to no role;
-- analytics.get_started checks the caller and joins them. "Ever" on purpose: a done step stays done.
-- Spec: agent-os/specs/2026-12-22-1329-get-started

-- invite_tech: an invite was ever made (any state, soft deleted too) or a tech is or was a member.
-- split_saved: after signup the business default or a tech's percent was saved. A join or rejoin
-- also sets a percent (with active), so it does not count.
create function identity.get_started_signals(business uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'invite_tech',
      exists (select 1 from identity.invites i where i.business_id = get_started_signals.business)
      or exists (select 1 from identity.memberships m
                   join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
                  where m.business_id = get_started_signals.business and r.key = 'technician'),
    'split_saved',
      exists (select 1 from audit.log l
                join identity.businesses b on b.id = l.business_id
               where l.business_id = get_started_signals.business
                 and l.occurred_at > b.created_at
                 and l.action in ('identity.businesses.update', 'identity.memberships.update')
                 and case l.table_name
                       when 'identity.businesses' then 'default_tech_percent' = any (l.changed_columns)
                       else 'tech_percent' = any (l.changed_columns)
                            and not 'active' = any (l.changed_columns)
                     end))
$$;

-- job_types_saved: after signup a job type was added, edited, archived or got a percent. The
-- trade pack load (an insert with trade_pack) is part of signup, even as its own request.
-- create_job: a job was ever made. close_job: a job is or was done (a later change keeps it).
create function jobs.get_started_signals(business uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'job_types_saved',
      exists (select 1 from audit.log l
                join identity.businesses b on b.id = l.business_id
               where l.business_id = get_started_signals.business
                 and l.table_name = 'jobs.job_types'
                 and l.occurred_at > b.created_at
                 -- An edit's new version copies trade_pack, but the edit's update counts.
                 and not (l.action = 'jobs.job_types.insert' and l.after ->> 'trade_pack' is not null)),
    'create_job',
      exists (select 1 from jobs.jobs j where j.business_id = get_started_signals.business),
    'close_job',
      exists (select 1 from jobs.jobs j
               where j.business_id = get_started_signals.business and j.status = 'done')
      or exists (select 1 from audit.log l
                  where l.business_id = get_started_signals.business
                    and l.table_name = 'jobs.jobs'
                    and l.after ->> 'status' = 'done'))
$$;

-- settle_up: a settlement was ever closed.
create function ledger.get_started_signals(business uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'settle_up',
      exists (select 1 from ledger.settlements s where s.business_id = get_started_signals.business))
$$;

revoke execute on function identity.get_started_signals(uuid), jobs.get_started_signals(uuid),
  ledger.get_started_signals(uuid) from public, anon, authenticated, service_role, jovi_api;

-- Answers {outcome}: ok {steps [{key, done}] x5, done_count, all_done, hidden, show} |
-- not_found (not a member, live). Raises 42501 for a member without business.manage (live).
create function analytics.get_started(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  people jsonb;
  work jsonb;
  money jsonb;
  done boolean[];
  hidden boolean;
  done_count integer;
begin
  if not coalesce(get_started.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(get_started.business, 'business.manage') then
    raise exception 'only someone who manages the business reads get started'
      using errcode = 'insufficient_privilege';
  end if;

  people := identity.get_started_signals(get_started.business);
  work := jobs.get_started_signals(get_started.business);
  money := ledger.get_started_signals(get_started.business);
  -- Same order as getStartedStepKeys in @jovi/shared.
  done := array[
    (people ->> 'split_saved')::boolean or (work ->> 'job_types_saved')::boolean,
    (people ->> 'invite_tech')::boolean,
    (work ->> 'create_job')::boolean,
    (work ->> 'close_job')::boolean,
    (money ->> 'settle_up')::boolean];
  done_count := cardinality(array_remove(done, false));
  hidden := exists (select 1 from analytics.get_started g
                     where g.business_id = get_started.business
                       and g.hidden_at is not null and g.deleted_at is null);

  return jsonb_build_object(
    'outcome', 'ok',
    'steps', (select jsonb_agg(jsonb_build_object('key', k.key, 'done', done[k.n]) order by k.n)
                from unnest(array['job_types_and_split', 'invite_tech', 'create_job', 'close_job',
                                  'settle_up']) with ordinality k(key, n)),
    'done_count', done_count,
    'all_done', done_count = cardinality(done),
    'hidden', hidden,
    'show', not hidden and done_count < cardinality(done));
end
$$;

-- Hides the card for the whole business. Hiding again keeps the first time and logs nothing.
-- Same answers and errors as analytics.get_started.
create function analytics.hide_get_started(business uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(hide_get_started.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not platform.can(hide_get_started.business, 'business.manage') then
    raise exception 'only someone who manages the business hides get started'
      using errcode = 'insufficient_privilege';
  end if;
  insert into analytics.get_started (business_id, hidden_at, hidden_by)
  values (hide_get_started.business, now(), auth.uid())
  on conflict (business_id) do nothing;
  return analytics.get_started(hide_get_started.business);
end
$$;

revoke execute on function analytics.get_started(uuid), analytics.hide_get_started(uuid)
  from public, anon, authenticated, service_role;
grant execute on function analytics.get_started(uuid), analytics.hide_get_started(uuid) to jovi_api;
