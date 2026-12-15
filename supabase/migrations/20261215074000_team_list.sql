-- Team list: members, pending invites, resend and cancel an invite (B114).
-- Spec: agent-os/specs/2026-12-15-0635-team-list
-- All four need team.manage in the business (same 42501 for another business). Reads write no
-- audit row; resend and cancel are logged by the audit trigger on identity.invites.

-- Cross-module door: open jobs per tech in one business (taken statuses, as free_techs).
-- Granted to no one; identity.team_members runs it as the owner.
create function jobs.open_job_counts(business uuid) returns table (tech_id uuid, open_jobs int)
language sql stable security definer set search_path = '' as $$
  select j.tech_id, count(*)::int
    from jobs.jobs j
   where j.business_id = open_job_counts.business and j.tech_id is not null
     and j.status in ('accepted', 'on_the_way', 'arrived') and j.deleted_at is null
   group by j.tech_id
$$;

revoke execute on function jobs.open_job_counts(uuid) from public, anon, authenticated, service_role;

-- Answers a jsonb array: managers first, then active, then disabled, each by name. Removed
-- memberships and removed people are left out.
create function identity.team_members(business uuid) returns jsonb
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
           coalesce(o.open_jobs, 0) as open_jobs
      from identity.memberships m
      join identity.users u on u.id = m.user_id and u.deleted_at is null
      join identity.roles r on r.id = m.role_id
      join identity.businesses b on b.id = m.business_id
      left join jobs.open_job_counts(team_members.business) o on o.tech_id = m.user_id
     where m.business_id = team_members.business and m.deleted_at is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', user_id, 'name', name, 'phone', phone, 'role_key', role_key,
           'role_name', role_name, 'manages', manages, 'takes_jobs', takes_jobs, 'active', active,
           'tech_percent', tech_percent, 'percent_in_use', percent_in_use, 'open_jobs', open_jobs)
           order by manages desc, active desc, name, user_id), '[]'::jsonb)
    into answer from member;
  return answer;
end
$$;

-- Answers a jsonb array of open invites, newest first. Expired ones stay (resend helps them);
-- used, canceled and replaced ones are left out. Never the token hash.
create function identity.pending_invites(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  answer jsonb;
begin
  if not platform.can(pending_invites.business, 'team.manage') then
    raise exception 'only someone who manages the team can read its invites'
      using errcode = 'insufficient_privilege';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', i.id, 'name', i.name, 'phone', i.phone, 'tech_percent', i.tech_percent,
           'sent_at', i.created_at, 'expires_at', i.expires_at, 'expired', i.expires_at <= now())
           order by i.created_at desc, i.id), '[]'::jsonb)
    into answer
    from identity.invites i
   where i.business_id = pending_invites.business and i.deleted_at is null and i.used_at is null;
  return answer;
end
$$;

-- A new link for an open invite: same phone, name and percent, 7 days from now; the old one is
-- replaced (as create_invite does). Answers {outcome, invite}: resent | used | already_member |
-- not_found. Only resent names the invite.
create function identity.resend_invite(business uuid, invite uuid, token_hash bytea) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  old identity.invites;
  saved identity.invites;
begin
  if not platform.can(resend_invite.business, 'team.manage') then
    raise exception 'only someone who manages the team can resend an invite'
      using errcode = 'insufficient_privilege';
  end if;

  select i.* into old from identity.invites i
   where i.id = resend_invite.invite and i.business_id = resend_invite.business;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- Same lock as create_invite, so two sends for one phone never race the open-invite index.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(resend_invite.business::text || old.phone, 0));
  select i.* into old from identity.invites i where i.id = old.id for update;

  if old.used_at is not null then
    return jsonb_build_object('outcome', 'used');
  end if;
  if old.deleted_at is not null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if exists (
       select 1 from identity.memberships m join identity.users u on u.id = m.user_id
        where m.business_id = resend_invite.business and u.phone = old.phone
          and m.active and m.deleted_at is null and u.deleted_at is null) then
    return jsonb_build_object('outcome', 'already_member');
  end if;

  update identity.invites i set deleted_at = now() where i.id = old.id;

  insert into identity.invites (business_id, phone, name, tech_percent, token_hash, expires_at,
                                invited_by)
  values (old.business_id, old.phone, old.name, old.tech_percent, resend_invite.token_hash,
          -- 7 days: INVITE_DAYS in packages/shared/src/contract/identity.ts.
          now() + interval '7 days', auth.uid())
  returning * into saved;

  return jsonb_build_object('outcome', 'resent', 'invite', jsonb_build_object(
    'id', saved.id, 'business_id', saved.business_id, 'phone', saved.phone, 'name', saved.name,
    'tech_percent', saved.tech_percent, 'expires_at', saved.expires_at));
end
$$;

-- Answers {outcome}: canceled | used | not_found. Canceled or replaced again: no update, so no
-- audit row.
create function identity.cancel_invite(business uuid, invite uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  old identity.invites;
begin
  if not platform.can(cancel_invite.business, 'team.manage') then
    raise exception 'only someone who manages the team can cancel an invite'
      using errcode = 'insufficient_privilege';
  end if;

  select i.* into old from identity.invites i
   where i.id = cancel_invite.invite and i.business_id = cancel_invite.business
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if old.used_at is not null then
    return jsonb_build_object('outcome', 'used');
  end if;
  if old.deleted_at is null then
    update identity.invites i set deleted_at = now() where i.id = old.id;
  end if;
  return jsonb_build_object('outcome', 'canceled');
end
$$;

revoke execute on function identity.team_members(uuid), identity.pending_invites(uuid),
  identity.resend_invite(uuid, uuid, bytea), identity.cancel_invite(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function identity.team_members(uuid), identity.pending_invites(uuid),
  identity.resend_invite(uuid, uuid, bytea), identity.cancel_invite(uuid, uuid) to jovi_api;
