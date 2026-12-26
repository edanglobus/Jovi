-- The join page shows the link's last day in the business's time zone (B695).
-- Spec: agent-os/specs/2026-12-26-0131-join-time-zone. Same signature, so the grants stay.
create or replace function identity.preview_invite(token_hash bytea) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('business_name', b.name, 'invited_name', i.name,
                            'expires_at', i.expires_at, 'time_zone', b.time_zone)
    from identity.invites i
    join identity.businesses b on b.id = i.business_id and b.deleted_at is null
   where i.token_hash = preview_invite.token_hash and i.used_at is null
     and i.deleted_at is null and i.expires_at > now()
$$;
