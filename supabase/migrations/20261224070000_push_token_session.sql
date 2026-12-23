-- A push token lives as long as the session that saved it (B512).
-- Spec: agent-os/specs/2026-12-23-2110-push-stops-dead-session

-- Null: not known (saved before this, or by an API version that sends none). No foreign key on
-- purpose: auth.sessions is Supabase's own table, and ours must not block or slow its deletes.
alter table messaging.push_tokens add column session_id uuid;

-- Replaced, not added next to the old one: with both, a one-argument call would be ambiguous. The
-- API version still running calls it with one argument, which the default keeps working.
drop function messaging.register_push_token(text);

-- As in 20261222150000, and keeps the session the save came with, also over an older one. Only a
-- late save by the same person from a session no longer live (its access token works for up to an
-- hour more) leaves a live stored session: else the phone gets nothing until the next app start.
create function messaging.register_push_token(token text, session_id uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'sign in first' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from identity.users u where u.id = caller and u.deleted_at is null) then
    raise exception 'account deleted' using errcode = 'insufficient_privilege';
  end if;
  insert into messaging.push_tokens as p (user_id, token, session_id)
  values (caller, register_push_token.token, register_push_token.session_id)
  on conflict on constraint push_tokens_token_key do update
    set user_id = excluded.user_id,
        session_id = case
          when p.user_id = excluded.user_id
           and excluded.session_id is not null
           and not exists (select 1 from auth.sessions s
                            where s.id = excluded.session_id and s.user_id = excluded.user_id
                              and (s.not_after is null or s.not_after > now()))
           and exists (select 1 from auth.sessions s
                        where s.id = p.session_id and s.user_id = p.user_id
                          and (s.not_after is null or s.not_after > now()))
          then p.session_id
          else excluded.session_id
        end,
        updated_at = now();

  delete from messaging.push_tokens p
   where p.user_id = caller
     and p.id not in (select k.id from messaging.push_tokens k
                       where k.user_id = caller
                       order by k.updated_at desc, k.id desc
                       limit 10);
end
$$;
revoke execute on function messaging.register_push_token(text, uuid)
  from public, anon, authenticated;
grant execute on function messaging.register_push_token(text, uuid) to jovi_api;

-- As in 20261222150000, and only tokens with a live session of this person: the token's own, or any
-- when it is not known, so a person turned off before this change gets nothing.
-- Plan checked in supabase/tests/hot_query_plans.sql: keep its copy the same.
create or replace function messaging.push_tokens_of(person uuid) returns text[]
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'system only' using errcode = 'insufficient_privilege';
  end if;
  return (
    select coalesce(array_agg(p.token order by p.updated_at desc, p.id desc), '{}')
      from messaging.push_tokens p
      join identity.users u on u.id = p.user_id and u.deleted_at is null
     where p.user_id = push_tokens_of.person
       and exists (select 1 from auth.sessions s
                    where s.user_id = p.user_id
                      and (p.session_id is null or s.id = p.session_id)
                      and (s.not_after is null or s.not_after > now())));
end
$$;
