-- First steps ask for the business's address (B994): without one no customer email is sent, and only
-- the address page said so. Older apps don't know the step, so it has its own door.
-- Spec: agent-os/specs/2027-01-01-2230-first-steps-address

set local lock_timeout = '5s';

-- The door for other modules. Granted to no one.
create function identity.has_address(business uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from identity.businesses b
                  where b.id = has_address.business and b.address_street is not null)
$$;
revoke all on function identity.has_address(uuid) from public;

-- analytics.get_started_needed plus add_address, second. The checks and errors are the same.
create function analytics.get_started_with_address(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  answer jsonb := analytics.get_started_needed(get_started_with_address.business);
  has_address boolean;
  all_done boolean;
begin
  if answer ->> 'outcome' <> 'ok' then
    return answer;
  end if;
  has_address := identity.has_address(get_started_with_address.business);
  all_done := (answer ->> 'all_done')::boolean and has_address;
  return answer || jsonb_build_object(
    'steps', jsonb_insert(answer -> 'steps', '{1}',
                          jsonb_build_object('key', 'add_address', 'done', has_address)),
    'done_count', (answer ->> 'done_count')::integer + has_address::integer,
    'all_done', all_done,
    'show', not (answer ->> 'hidden')::boolean and not all_done);
end
$$;
revoke execute on function analytics.get_started_with_address(uuid)
  from public, anon, authenticated, service_role;
grant execute on function analytics.get_started_with_address(uuid) to jovi_api;
