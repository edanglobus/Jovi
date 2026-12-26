-- B714: 30 days after a business closed, the names and phones of its outside techs are erased. Nobody
-- can open the business then, so nobody could erase them by hand.
-- Spec: agent-os/specs/2026-12-26-1130-outside-techs-erased

-- Answers how many it erased. Not a definer and granted to no one: pg_cron runs it as the owner.
create function identity.erase_closed_outside_techs(max_rows integer) returns integer
language plpgsql set search_path = '' as $$
declare
  -- The restore window (standards/database/audit-and-delete.md).
  keep constant interval := interval '30 days';
  one record;
  erased integer := 0;
begin
  -- The time on the business, not identity.closed_businesses: that list keeps the first close, also
  -- after the business was opened again.
  for one in
    select o.business_id, o.user_id
      from identity.outside_techs o
      join identity.businesses b on b.id = o.business_id
     where o.deleted_at is null and b.deleted_at <= now() - keep
     order by b.deleted_at, o.id
  loop
    -- Counts the erased ones, not a limit on the read: people whose erase fails every night take no room.
    exit when erased >= erase_closed_outside_techs.max_rows;

    -- Read both again under the lock: the business may be open again, or the person gone.
    -- A row someone holds waits for the next night.
    perform 1 from identity.businesses b
     where b.id = one.business_id and b.deleted_at <= now() - keep
       for share skip locked;
    continue when not found;
    perform 1 from identity.outside_techs o
     where o.business_id = one.business_id and o.user_id = one.user_id and o.deleted_at is null
       for update skip locked;
    continue when not found;

    -- One person's failure undoes only their own erase, and they are tried again the next night.
    begin
      perform identity.erase_outside_tech_data(one.business_id, one.user_id, now());
      -- Ids only (ADR 0011), as identity.remove_outside_tech. No actor: a timer did it.
      perform audit.record(one.business_id, null, 'team.erase', 'identity.erased_members', one.user_id,
                           null, null, null);
      erased := erased + 1;
    exception when others then
      -- The SQLSTATE only: the message can hold a name or a phone.
      raise warning 'outside tech % of closed business % was not erased: %', one.user_id, one.business_id, sqlstate;
    end;
  end loop;
  return erased;
end
$$;

revoke all on function identity.erase_closed_outside_techs(integer)
  from public, anon, authenticated, service_role;

-- Daily at 04:11 UTC, away from the other nightly jobs. cron.schedule replaces a job of the same name.
select cron.schedule('erase-closed-outside-techs', '11 4 * * *',
                     'select identity.erase_closed_outside_techs(500)');
