-- Email footer, one-click unsubscribe and the per-business suppression list (B125, ADR 0020
-- point 4, CAN-SPAM). Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe

-- The list keeps the sha256 of the trimmed, lower case address, never the address: erasing a
-- customer (B59, CCPA) clears the address and the unsubscribe still holds. A plain sha256 of an
-- address can be found again by hashing guessed addresses, so the hash is still personal data
-- (audit.columns marks it personal; same care as the address in exports and logs).
create function messaging.email_hash(email text) returns bytea
language sql immutable set search_path = '' as $$
  select sha256(convert_to(lower(btrim(email)), 'UTF8'))
$$;

-- Append-only: rows are never changed or deleted (no grant or policy for it). id is only for
-- the audit log (it keys rows by a uuid id); one row per business and address.
create table messaging.email_suppressions (
  id uuid primary key default gen_random_uuid(),
  -- restrict: businesses are only soft deleted, and the list must outlive any change to them.
  business_id uuid not null references identity.businesses (id) on delete restrict,
  email_hash bytea not null,
  created_at timestamptz not null default now(),
  constraint email_suppressions_one unique (business_id, email_hash),
  constraint email_suppressions_sha256 check (octet_length(email_hash) = 32)
);

create trigger audit after insert or update or delete on messaging.email_suppressions
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('messaging.email_suppressions', 'id', false),
  ('messaging.email_suppressions', 'business_id', false),
  ('messaging.email_suppressions', 'email_hash', true),
  ('messaging.email_suppressions', 'created_at', false);

-- Who may see customer details sees the list; writes only through unsubscribe_email.
alter table messaging.email_suppressions enable row level security;
grant select on messaging.email_suppressions to authenticated;
grant select on messaging.email_suppressions to service_role;
create policy email_suppressions_read on messaging.email_suppressions for select to authenticated
  using (business_id = any ((select platform.my_business_ids_with('customer.view'))::uuid[]));

-- Door of identity: {name, address} of a live business (address null when not set, B113), or
-- null. Granted to no one: only messaging functions call it.
create function identity.business_for_email(business uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', d ->> 'name', 'address', d -> 'address')
    from identity.businesses b
    cross join lateral identity.business_details_json(b) d
   where b.id = business_for_email.business and b.deleted_at is null
$$;

-- What a customer email needs: the business name and address and whether the address is on
-- the list. The caller needs customer.view in a live business (like the read policy), checked
-- first so a caller without it learns nothing about a business id (42501 for all of them).
-- Answers {outcome: found, name, address, suppressed} or {outcome: not_found} (removed since).
create function messaging.email_context(business uuid, email text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  target jsonb;
begin
  if not platform.can(email_context.business, 'customer.view') then
    raise exception 'customer.view is needed to prepare the business''s emails'
      using errcode = 'insufficient_privilege';
  end if;
  target := identity.business_for_email(email_context.business);
  if target is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return target || jsonb_build_object(
    'outcome', 'found',
    'suppressed', exists (select 1 from messaging.email_suppressions s
                           where s.business_id = email_context.business
                             and s.email_hash = messaging.email_hash(email_context.email)));
end
$$;

-- The unsubscribe page (no caller: the API checked the link token). {outcome: found, name} of a
-- live business, or {outcome: not_found}.
create function messaging.unsubscribe_target(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  target jsonb := identity.business_for_email(unsubscribe_target.business);
begin
  if target is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found', 'name', target ->> 'name');
end
$$;

-- Adds the address to a live business's list; the same address again changes nothing.
-- {outcome: unsubscribed, name} or {outcome: not_found}. Only after the link token checked out.
create function messaging.unsubscribe_email(business uuid, email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  target jsonb := identity.business_for_email(unsubscribe_email.business);
begin
  if target is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  insert into messaging.email_suppressions (business_id, email_hash)
  values (unsubscribe_email.business, messaging.email_hash(unsubscribe_email.email))
  on conflict (business_id, email_hash) do nothing;
  return jsonb_build_object('outcome', 'unsubscribed', 'name', target ->> 'name');
end
$$;

revoke execute on function messaging.email_hash(text), identity.business_for_email(uuid),
  messaging.email_context(uuid, text), messaging.unsubscribe_target(uuid),
  messaging.unsubscribe_email(uuid, text)
  from public, anon, authenticated;
grant execute on function messaging.email_context(uuid, text), messaging.unsubscribe_target(uuid),
  messaging.unsubscribe_email(uuid, text)
  to jovi_api;
