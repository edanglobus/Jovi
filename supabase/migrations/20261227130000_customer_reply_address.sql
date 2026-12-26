-- Where a customer's reply goes (B722): the login email of the business's owner.
-- Spec: agent-os/specs/2026-12-26-1300-customer-reply-address

-- The login email of the owner longest in the business who has one (order as
-- platform.email_cap_owner); null when none has, or the business is closed. user_logins.email is
-- proven by a code; auth.users.email may be a placeholder. Granted to no one: only messaging calls it.
create function identity.owner_login_email(business uuid) returns text
language sql stable security definer set search_path = '' as $$
  select l.email
    from identity.memberships m
    join identity.businesses b on b.id = m.business_id and b.deleted_at is null
    join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
    join identity.users u on u.id = m.user_id and u.deleted_at is null
    join identity.user_logins l on l.user_id = m.user_id
   where m.business_id = owner_login_email.business and r.key = 'owner'
     and m.active and m.deleted_at is null
   order by m.created_at, m.id
   limit 1
$$;

revoke execute on function identity.owner_login_email(uuid)
  from public, anon, authenticated, service_role, jovi_api;

-- The API reads it with no caller, right before it sends. A signed-in person may not: it would
-- tell a tech the owner's login email.
create function messaging.reply_address(business uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    raise exception 'only the API reads the reply address' using errcode = 'insufficient_privilege';
  end if;
  return identity.owner_login_email(reply_address.business);
end
$$;

revoke execute on function messaging.reply_address(uuid)
  from public, anon, authenticated, service_role;
grant execute on function messaging.reply_address(uuid) to jovi_api;
