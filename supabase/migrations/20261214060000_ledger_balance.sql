-- Ledger and balance (F5, B17): balances and lines read from ledger entries, the owner's amount
-- correction as a new entry, and a lock on a closed job's money.
-- Spec: agent-os/specs/2026-12-14-0600-ledger-balance

-- A new action ----------------------------------------------------------------------------------

-- 8.6 "Balances and settlements": a tech sees their own, view only.
insert into identity.permissions (key, description) values
  ('balance.view_own', 'See your own balance and ledger lines');

-- Existing businesses: owners hold every action, techs see their own balance.
insert into identity.role_permissions (business_id, role_id, permission_key)
select r.business_id, r.id, 'balance.view_own'
  from identity.roles r
 where r.key in ('owner', 'technician') and r.deleted_at is null
on conflict do nothing;

-- New businesses: the same function as 20261213190000, with balance.view_own for techs.
create or replace function identity.create_business(
  new_id uuid, new_name text, new_time_zone text, new_tech_percent smallint
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  saved identity.businesses;
  person identity.users;
  verified_phone text;
  owner_role uuid;
  tech_role uuid;
begin
  if caller is null then
    raise exception 'sign in first' using errcode = 'insufficient_privilege';
  end if;
  -- Two taps with the same id wait here, so the second one answers existing, not a key error.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new_id::text, 0));

  select * into saved from identity.businesses b where b.id = new_id;
  if found then
    if saved.deleted_at is null and exists (
         select 1 from identity.memberships m
           join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
          where m.business_id = new_id and m.user_id = caller and r.key = 'owner'
            and m.deleted_at is null and r.deleted_at is null) then
      return jsonb_build_object('outcome', 'existing', 'business', jsonb_build_object(
        'id', saved.id, 'name', saved.name, 'time_zone', saved.time_zone,
        'default_tech_percent', saved.default_tech_percent));
    end if;
    return jsonb_build_object('outcome', 'id_taken');
  end if;

  -- The API checks names with Intl; this list is the one Postgres uses, so it has the last word.
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new_time_zone) then
    return jsonb_build_object('outcome', 'unknown_time_zone');
  end if;

  select * into person from identity.users u where u.id = caller;
  if found and person.deleted_at is not null then
    return jsonb_build_object('outcome', 'phone_not_verified');
  end if;
  if not found then
    select identity.e164_of_auth_phone(a.phone) into verified_phone
      from auth.users a where a.id = caller and a.phone_confirmed_at is not null;
    if verified_phone is null then
      return jsonb_build_object('outcome', 'phone_not_verified');
    end if;
    -- The same person creating two businesses at once: the first insert wins, both go on.
    insert into identity.users (id, phone) values (caller, verified_phone) on conflict (id) do nothing;
  end if;

  insert into identity.businesses (id, name, time_zone, default_tech_percent)
    values (new_id, btrim(new_name), new_time_zone, new_tech_percent)
    returning * into saved;
  insert into identity.roles (business_id, key, name) values (new_id, 'owner', 'Owner')
    returning id into owner_role;
  insert into identity.roles (business_id, key, name) values (new_id, 'technician', 'Technician')
    returning id into tech_role;
  -- 8.6: the owner holds every action; a tech accepts, moves and closes their own jobs and sees
  -- their own balance.
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select new_id, owner_role, p.key from identity.permissions p;
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select new_id, tech_role, k
      from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
  insert into identity.memberships (business_id, user_id, role_id) values (new_id, caller, owner_role);

  return jsonb_build_object('outcome', 'created', 'business', jsonb_build_object(
    'id', saved.id, 'name', saved.name, 'time_zone', saved.time_zone,
    'default_tech_percent', saved.default_tech_percent));
end
$$;

-- Corrections ----------------------------------------------------------------------------------

grant usage on schema ledger to jovi_api;

-- A correction is the owner's change of a closed job's amount (F4): a new line, never an edit.
alter table ledger.entries drop constraint entries_kind_check;
alter table ledger.entries
  add constraint entries_kind_check check (kind in ('job', 'correction')),
  add constraint entries_correction_job check (kind <> 'correction' or job_id is not null);

-- A job's moves so far: its close move plus its corrections. Null when it has none (canceled).
create or replace function ledger.job_move_cents(job uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select sum(e.cents)::bigint from ledger.entries e
   where e.job_id = job_move_cents.job and e.kind in ('job', 'correction')
$$;

-- The ledger's door for corrections (granted to no one; jobs.correct_amount calls it).
create function ledger.record_job_correction(business uuid, tech uuid, job uuid, cents bigint)
returns void
language sql security definer set search_path = '' as $$
  insert into ledger.entries (business_id, tech_id, job_id, kind, cents, created_by)
  values (record_job_correction.business, record_job_correction.tech, record_job_correction.job,
          'correction', record_job_correction.cents, auth.uid())
$$;

-- Balances ---------------------------------------------------------------------------------------

-- Balance = sum of a tech's entries, never stored (F5). Settlements (B18) will count only the
-- entries since the last one, here and in entries_page. Needs balance.view_own; with
-- balance.view_all, one row per tech with entries, else only the caller's row.
create function ledger.balances(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(balances.business, 'balance.view_own') then
    raise exception 'only someone who sees balances can read them'
      using errcode = 'insufficient_privilege';
  end if;
  if platform.can(balances.business, 'balance.view_all') then
    return coalesce((
      select jsonb_agg(jsonb_build_object('tech_id', t.tech_id, 'balance_cents', t.cents)
                       order by t.tech_id)
        from (select e.tech_id, sum(e.cents)::bigint as cents from ledger.entries e
               where e.business_id = balances.business group by e.tech_id) t), '[]');
  end if;
  return jsonb_build_array(jsonb_build_object(
    'tech_id', auth.uid(),
    'balance_cents', coalesce((select sum(e.cents)::bigint from ledger.entries e
                                where e.business_id = balances.business
                                  and e.tech_id = auth.uid()), 0)));
end
$$;

-- One page of a tech's entries, newest first, before (before_at, before_id) when given.
-- Answers {outcome}: ok {entries} | not_found (another tech's lines without balance.view_all).
create function ledger.entries_page(business uuid, tech uuid, before_at timestamptz,
                                    before_id uuid, max_rows integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(entries_page.business, 'balance.view_own') then
    raise exception 'only someone who sees balances can read lines'
      using errcode = 'insufficient_privilege';
  end if;
  if entries_page.tech is distinct from auth.uid()
     and not platform.can(entries_page.business, 'balance.view_all') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'ok', 'entries', coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'tech_id', p.tech_id, 'job_id', p.job_id,
                                        'kind', p.kind, 'cents', p.cents,
                                        'created_by', p.created_by, 'created_at', p.created_at)
                     order by p.created_at desc, p.id desc)
      from (select e.* from ledger.entries e
             where e.business_id = entries_page.business and e.tech_id = entries_page.tech
               and (entries_page.before_at is null
                    or (e.created_at, e.id) < (entries_page.before_at, entries_page.before_id))
             order by e.created_at desc, e.id desc
             -- The API asks for its page size (at most 100) plus one, to know if more follow.
             limit least(greatest(entries_page.max_rows, 1), 101)) p), '[]'));
end
$$;

-- Closed money is locked -------------------------------------------------------------------------

-- A closed job's money, tech, closer, time and reason never change; only jobs.correct_amount
-- may change the amount and shares. It sets jobs.correcting for that one update, and the update
-- must run as the role that owns jobs.correct_amount, so service_role (which may update jobs)
-- can't pass by setting the flag itself. App roles can't update jobs at all.
create function jobs.lock_closed_money() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status not in ('done', 'canceled') then
    return new;
  end if;
  if (new.tech_id, new.payment_method, new.paid_to, new.tech_percent, new.closed_at,
      new.closed_by, new.cancel_reason)
     is distinct from (old.tech_id, old.payment_method, old.paid_to, old.tech_percent,
                       old.closed_at, old.closed_by, old.cancel_reason)
     or ((new.amount_cents, new.tech_share_cents, new.business_share_cents)
         is distinct from (old.amount_cents, old.tech_share_cents, old.business_share_cents)
         and (coalesce(current_setting('jobs.correcting', true), '') <> 'on'
              or current_user <> (select r.rolname from pg_catalog.pg_proc p
                                    join pg_catalog.pg_roles r on r.oid = p.proowner
                                   where p.oid = 'jobs.correct_amount(uuid,uuid,jsonb)'::pg_catalog.regprocedure))) then
    raise exception 'a closed job''s money changes only by a correction'
      using errcode = 'object_not_in_prerequisite_state';
  end if;
  return new;
end
$$;
create trigger lock_closed_money before update on jobs.jobs
  for each row execute function jobs.lock_closed_money();

-- Part lines are written once, by close (after the job is done, so inserts stay allowed), and
-- never updated or deleted.
create function jobs.refuse_part_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'part lines of a closed job never change' using errcode = 'object_not_in_prerequisite_state';
end
$$;
create trigger refuse_update_delete before update or delete on jobs.job_parts
  for each row execute function jobs.refuse_part_change();

-- Correct a closed job's amount ------------------------------------------------------------------

-- Checks a correction and locks the job row. Needs job.change_amount_after_close (8.6: owner).
-- Only a done job has money. Answers {outcome}: ok | not_found | illegal.
create function jobs.correct_check(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(correct_check.business, 'job.change_amount_after_close') then
    raise exception 'only someone who changes amounts after close can correct one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = correct_check.job and j.business_id = correct_check.business
     and j.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status <> 'done' then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object('outcome', 'ok');
end
$$;

-- What the API needs to split again, with the job locked: the saved percent, payer and parts.
-- Answers {outcome}: ready {tech_percent, paid_to, parts [{cost_cents, paid_by}]} | not_found |
-- illegal.
create function jobs.correct_view(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  checked jsonb := jobs.correct_check(correct_view.business, correct_view.job);
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  return (select jsonb_build_object(
            'outcome', 'ready', 'tech_percent', j.tech_percent, 'paid_to', j.paid_to,
            'parts', coalesce((select jsonb_agg(jsonb_build_object('cost_cents', p.cost_cents,
                                                                   'paid_by', p.paid_by)
                                                order by p.line)
                                 from jobs.job_parts p where p.job_id = j.id), '[]'))
            from jobs.jobs j where j.id = correct_view.job);
end
$$;

-- Saves the new amount and shares the API split (keys of money: amount_cents, tech_share_cents,
-- business_share_cents, balance_change_cents) and writes one correction entry: the new move
-- minus the job's moves so far, none when that is 0. The audit log keeps the amount before and
-- after. Answers {outcome}: corrected {job, close, correction_cents} | not_found | illegal.
create function jobs.correct_amount(business uuid, job uuid, money jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  checked jsonb := jobs.correct_check(correct_amount.business, correct_amount.job);
  saved jobs.jobs;
  difference bigint;
begin
  if checked ->> 'outcome' <> 'ok' then
    return checked;
  end if;
  -- No exception handler may wrap this update: an error must end the transaction, or the flag
  -- would stay on after it.
  perform pg_catalog.set_config('jobs.correcting', 'on', true);
  update jobs.jobs j set amount_cents = (correct_amount.money ->> 'amount_cents')::bigint,
         tech_share_cents = (correct_amount.money ->> 'tech_share_cents')::bigint,
         business_share_cents = (correct_amount.money ->> 'business_share_cents')::bigint
   where j.id = correct_amount.job
  returning * into saved;
  perform pg_catalog.set_config('jobs.correcting', '', true);
  -- The same rule as close: whoever holds the money owes the other side its share.
  if (correct_amount.money ->> 'balance_change_cents')::bigint is distinct from
     (case saved.paid_to when 'tech' then 0 - saved.business_share_cents
                         else saved.tech_share_cents end) then
    raise exception 'the ledger move does not match the shares and who was paid'
      using errcode = 'invalid_parameter_value';
  end if;
  difference := (correct_amount.money ->> 'balance_change_cents')::bigint
                - coalesce(ledger.job_move_cents(correct_amount.job), 0);
  if difference <> 0 then
    perform ledger.record_job_correction(correct_amount.business, saved.tech_id,
                                         correct_amount.job, difference);
  end if;
  return jsonb_build_object('outcome', 'corrected', 'job', jobs.job_answer(saved),
                            'close', jobs.close_answer(saved), 'correction_cents', difference);
end
$$;

revoke execute on function ledger.record_job_correction(uuid, uuid, uuid, bigint),
  ledger.balances(uuid), ledger.entries_page(uuid, uuid, timestamptz, uuid, integer),
  jobs.lock_closed_money(), jobs.refuse_part_change(), jobs.correct_check(uuid, uuid),
  jobs.correct_view(uuid, uuid), jobs.correct_amount(uuid, uuid, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function ledger.balances(uuid),
  ledger.entries_page(uuid, uuid, timestamptz, uuid, integer), jobs.correct_view(uuid, uuid),
  jobs.correct_amount(uuid, uuid, jsonb)
  to jovi_api;
