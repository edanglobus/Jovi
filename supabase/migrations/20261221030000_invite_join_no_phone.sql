-- Join by invite link with no phone match, invite preview, login email on the team list (B38).
-- Spec: agent-os/specs/2026-12-21-0300-invite-a-tech-phone
-- V0 accounts have no verified phone (B132, ADR 0020), so the one-time token is the proof: the
-- invite binds to the first account that uses it (B130 choice 1).

-- Answers {outcome, business}: joined | expired | not_found. The caller must have signed up (a
-- live identity user). Keeps the B305 membership lock, the "disabled member comes back as
-- technician" rule and the retry rule from 20261220173100.
create or replace function identity.join_invite(token_hash bytea) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  invite identity.invites;
  person identity.users;
  saved identity.businesses;
  tech_role uuid;
  membership uuid;
begin
  if caller is null then
    raise exception 'sign in first' using errcode = 'insufficient_privilege';
  end if;

  -- Same lock as erase_member, disable_member and leave_business (all of the caller's
  -- memberships, by id), taken before the invite row as erase_member does.
  perform 1 from identity.memberships m where m.user_id = caller order by m.id for update;

  select * into invite from identity.invites i where i.token_hash = join_invite.token_hash
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select * into saved from identity.businesses b where b.id = invite.business_id;
  if saved.deleted_at is not null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- No account (never signed up) or a removed person (comes back only by restore, B36).
  select * into person from identity.users u where u.id = caller;
  if not found or person.deleted_at is not null then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  if invite.used_by is distinct from caller then
    if invite.used_at is not null or invite.deleted_at is not null or invite.expires_at <= now() then
      return jsonb_build_object('outcome', 'expired');
    end if;

    -- The invite's phone is a contact phone only (B132): it and the invite's name fill only
    -- what the person left empty; a person with one keeps theirs.
    if person.phone is null or person.name is null then
      update identity.users u
         set phone = coalesce(u.phone, invite.phone), name = coalesce(u.name, invite.name)
       where u.id = caller;
    end if;

    select r.id into tech_role from identity.roles r
     where r.business_id = invite.business_id and r.key = 'technician' and r.deleted_at is null;
    if tech_role is null then
      raise exception 'business % has no technician role', invite.business_id;
    end if;

    select m.id into membership from identity.memberships m
     where m.business_id = invite.business_id and m.user_id = caller and m.deleted_at is null;
    if membership is null then
      insert into identity.memberships (business_id, user_id, role_id, tech_percent)
        values (invite.business_id, caller, tech_role, invite.tech_percent);
    else
      -- A disabled member invited again comes back as what the invite says: a technician with
      -- its percent, never with an old higher role.
      update identity.memberships m
         set active = true, role_id = tech_role, tech_percent = invite.tech_percent
       where m.id = membership and not m.active;
    end if;

    update identity.invites i set used_by = caller, used_at = now() where i.id = invite.id;
    -- One row that says who joined by which invite: ids and percent only, no phone or token.
    perform audit.record(invite.business_id, caller, 'identity.invites.join', 'identity.invites',
      invite.id, null,
      jsonb_build_object('used_by', caller, 'tech_percent', invite.tech_percent), null);
  elsif not exists (
          select 1 from identity.memberships m
           where m.business_id = invite.business_id and m.user_id = caller and m.active
             and m.deleted_at is null) then
    -- A retry answers the business only while the person is still in it.
    return jsonb_build_object('outcome', 'not_found');
  end if;

  return jsonb_build_object('outcome', 'joined', 'business', jsonb_build_object(
    'id', saved.id, 'name', saved.name, 'time_zone', saved.time_zone,
    'default_tech_percent', saved.default_tech_percent));
end
$$;

-- Before sign in (no caller): { business_name, invited_name } of a live invite, else null. One
-- answer for used, expired, replaced, canceled, unknown and deleted business. Never the phone,
-- percent, inviter or id (#539).
create function identity.preview_invite(token_hash bytea) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('business_name', b.name, 'invited_name', i.name)
    from identity.invites i
    join identity.businesses b on b.id = i.business_id and b.deleted_at is null
   where i.token_hash = preview_invite.token_hash and i.used_at is null
     and i.deleted_at is null and i.expires_at > now()
$$;

-- Same as 20261215074000 plus login_email (B130 choice 1): with no phone match, the owner sees
-- which login joined. Still only for team.manage in that business.
create or replace function identity.team_members(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  answer jsonb;
begin
  if not platform.can(team_members.business, 'team.manage') then
    raise exception 'only someone who manages the team can read it'
      using errcode = 'insufficient_privilege';
  end if;

  with member as (
    select m.user_id, u.name, u.phone, r.key as role_key, r.name as role_name,
           exists (select 1 from identity.role_permissions rp
                    where rp.business_id = m.business_id and rp.role_id = m.role_id
                      and rp.permission_key = 'business.manage' and rp.deleted_at is null) as manages,
           exists (select 1 from identity.role_permissions rp
                    where rp.business_id = m.business_id and rp.role_id = m.role_id
                      and rp.permission_key = 'job.accept' and rp.deleted_at is null) as takes_jobs,
           m.active, m.tech_percent,
           coalesce(m.tech_percent, b.default_tech_percent) as percent_in_use,
           coalesce(o.open_jobs, 0) as open_jobs,
           l.email as login_email
      from identity.memberships m
      join identity.users u on u.id = m.user_id and u.deleted_at is null
      join identity.roles r on r.id = m.role_id
      join identity.businesses b on b.id = m.business_id
      left join identity.user_logins l on l.user_id = m.user_id
      left join jobs.open_job_counts(team_members.business) o on o.tech_id = m.user_id
     where m.business_id = team_members.business and m.deleted_at is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', user_id, 'name', name, 'phone', phone, 'role_key', role_key,
           'role_name', role_name, 'manages', manages, 'takes_jobs', takes_jobs, 'active', active,
           'tech_percent', tech_percent, 'percent_in_use', percent_in_use, 'open_jobs', open_jobs,
           'login_email', login_email)
           order by manages desc, active desc, name, user_id), '[]'::jsonb)
    into answer from member;
  return answer;
end
$$;

revoke execute on function identity.preview_invite(bytea), identity.join_invite(bytea),
  identity.team_members(uuid) from public, anon, authenticated, service_role;
grant execute on function identity.preview_invite(bytea), identity.join_invite(bytea),
  identity.team_members(uuid) to jovi_api;
