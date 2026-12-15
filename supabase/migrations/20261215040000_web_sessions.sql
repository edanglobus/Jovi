-- Web "Stay logged in for 30 days" (B118). Spec: agent-os/specs/2026-12-15-0135-web-stay-logged-in
-- A remembered web session is a normal Supabase session with auth.sessions.not_after set to its
-- log in + 30 days; GoTrue refuses to refresh it after that. not_after is the API's only write
-- into auth (log out goes through GoTrue). plpgsql, so a missing not_after column (an undocumented
-- GoTrue column) fails the call, not this migration. No caller yet, like the SMS login functions.

-- Caps the user's session at log in + 30 days, never later than it already was; answers the cap.
-- null when the session is not this user's or does not exist. '720 hours', not '30 days': a day
-- interval follows the session time zone across a DST change, hours never do.
create function identity.remember_web_session(session_id uuid, user_id uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  ends_at timestamptz;
begin
  update auth.sessions s
     set not_after = least(coalesce(s.not_after, 'infinity'), s.created_at + interval '720 hours')
   where s.id = remember_web_session.session_id
     and s.user_id = remember_web_session.user_id
  returning s.not_after into ends_at;
  return ends_at;
end
$$;

-- The user's session's cap; null when the session is gone, not this user's or never remembered.
create function identity.web_session_ends_at(session_id uuid, user_id uuid) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select s.not_after from auth.sessions s
           where s.id = web_session_ends_at.session_id
             and s.user_id = web_session_ends_at.user_id);
end
$$;

revoke execute on function
  identity.remember_web_session(uuid, uuid), identity.web_session_ends_at(uuid, uuid)
  from public, anon, authenticated;
grant execute on function
  identity.remember_web_session(uuid, uuid), identity.web_session_ends_at(uuid, uuid)
  to jovi_api;
