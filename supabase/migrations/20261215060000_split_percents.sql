-- Change a tech's percent and the business default (B110).
-- Spec: agent-os/specs/2026-12-15-0529-tech-percent
-- Only identity.memberships.tech_percent and identity.businesses.default_tech_percent change.
-- A close reads them through identity.split_percents when it runs and saves its own percent on
-- the job, so closed jobs and their ledger lines keep theirs. The audit trigger on both tables
-- keeps the old and new percent (not personal in audit.columns).

-- percent null with follow_default puts the member back on the business default.
-- Answers {outcome: 'changed', member}, or {outcome: 'not_found' | 'invalid_percent'}.
-- The same percent again changes nothing, so the audit log gets no empty row.
create function identity.set_member_percent(
  business uuid, member uuid, percent smallint, follow_default boolean
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  membership identity.memberships;
  wanted smallint;
  business_percent smallint;
begin
  if not platform.can(set_member_percent.business, 'team.manage') then
    -- Same answer for another business and for a member without the action.
    raise exception 'only someone who manages the team can change a percent'
      using errcode = 'insufficient_privilege';
  end if;

  -- The API checks this too; here a direct caller gets an outcome, not a raw check error.
  if follow_default then
    wanted := null;
  elsif percent is null or percent not between 0 and 100 then
    return jsonb_build_object('outcome', 'invalid_percent');
  else
    wanted := percent;
  end if;

  -- A disabled or removed member is closed to the business: join sets their percent again.
  select m.* into membership from identity.memberships m
    join identity.users u on u.id = m.user_id and u.deleted_at is null
   where m.business_id = set_member_percent.business and m.user_id = set_member_percent.member
     and m.active and m.deleted_at is null
     for update of m;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  if membership.tech_percent is distinct from wanted then
    update identity.memberships m set tech_percent = wanted where m.id = membership.id;
  end if;

  select b.default_tech_percent into business_percent from identity.businesses b
   where b.id = set_member_percent.business;

  return jsonb_build_object('outcome', 'changed', 'member', jsonb_build_object(
    'business_id', membership.business_id, 'user_id', membership.user_id,
    'tech_percent', wanted, 'percent_in_use', coalesce(wanted, business_percent)));
end
$$;

-- Answers {outcome: 'changed', split}, or {outcome: 'not_found' | 'invalid_percent'}.
create function identity.set_business_split(business uuid, percent smallint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved identity.businesses;
begin
  if not platform.can(set_business_split.business, 'business.manage') then
    -- Same answer for another business and for a member without the action.
    raise exception 'only someone who manages the business can change its default percent'
      using errcode = 'insufficient_privilege';
  end if;

  select * into saved from identity.businesses b
   where b.id = set_business_split.business and b.deleted_at is null
     for update;
  -- can() already refuses a removed business; only a removal racing this call gets here.
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  if percent is null or percent not between 0 and 100 then
    return jsonb_build_object('outcome', 'invalid_percent');
  end if;

  if saved.default_tech_percent is distinct from percent then
    update identity.businesses b set default_tech_percent = percent where b.id = saved.id;
  end if;

  return jsonb_build_object('outcome', 'changed', 'split', jsonb_build_object(
    'business_id', saved.id, 'default_tech_percent', percent));
end
$$;

revoke execute on function identity.set_member_percent(uuid, uuid, smallint, boolean),
  identity.set_business_split(uuid, smallint) from public, anon, authenticated;
grant execute on function identity.set_member_percent(uuid, uuid, smallint, boolean),
  identity.set_business_split(uuid, smallint) to jovi_api;
