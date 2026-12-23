-- The owner edits a customer: name, phone, email and address (B503).
-- Spec: agent-os/specs/2026-12-23-0651-calendar-customers

-- Its own action, not customer.view: seeing a customer is not changing one. New businesses' owners
-- get it already: create_business gives the owner every key.
insert into identity.permissions (key, description) values
  ('customer.edit', 'Change a customer''s name, phone, email and address');

-- Existing businesses: owners hold every action.
insert into identity.role_permissions (business_id, role_id, permission_key)
select r.business_id, r.id, 'customer.edit'
  from identity.roles r
 where r.key = 'owner' and r.deleted_at is null
on conflict do nothing;

-- Door of jobs: what the owner saved is theirs now, so an undo of a tech's add (B435) keeps those
-- fields, and keeps the customer even when only the phone was saved. As jobs.keep_saved_email, but
-- also when the add made the customer. The caller holds the customer. Granted to no one.
create function jobs.keep_saved_customer(business uuid, customer uuid, fields text[]) returns void
language sql set search_path = '' as $$
  update jobs.tech_adds a
     set customer_made = false,
         filled = array(select f from unnest(a.filled) f where f <> all (keep_saved_customer.fields))
    from jobs.jobs j
   where j.business_id = keep_saved_customer.business and j.customer_id = keep_saved_customer.customer
     and a.business_id = j.business_id and a.job_id = j.id
     and (a.customer_made or a.filled && keep_saved_customer.fields)
$$;
revoke execute on function jobs.keep_saved_customer(uuid, uuid, text[])
  from public, anon, authenticated, service_role;

-- Changes only the keys in `changes`: name, phone, email, last_address; null or blank clears all but
-- the phone. Needs customer.edit, and customer.view: it answers the whole customer, and phone_taken
-- tells that a phone is known. Answers {outcome: edited, ...as customers.by_id}, {outcome:
-- phone_taken} (never whose) or {outcome: not_found}.
create function customers.edit(business uuid, customer uuid, changes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c customers.customers;
begin
  if not (platform.can(edit.business, 'customer.edit')
          and platform.can(edit.business, 'customer.view')) then
    raise exception 'only someone who edits and sees customers can edit one'
      using errcode = 'insufficient_privilege';
  end if;
  -- Locked before the read, so an edit of another field at the same moment stays.
  select * into c from customers.customers x
   where x.business_id = edit.business and x.id = edit.customer and x.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if changes ? 'name' then c.name := nullif(btrim(changes ->> 'name'), ''); end if;
  if changes ? 'phone' then c.phone := changes ->> 'phone'; end if;
  if changes ? 'email' then c.email := nullif(btrim(changes ->> 'email'), ''); end if;
  if changes ? 'last_address' then
    c.last_address := nullif(btrim(changes ->> 'last_address'), '');
  end if;
  begin
    -- Nothing new writes nothing, so the audit log gets no row.
    update customers.customers x
       set name = c.name, phone = c.phone, email = c.email, last_address = c.last_address
     where x.id = c.id
       and (x.name, x.phone, x.email, x.last_address)
           is distinct from (c.name, c.phone, c.email, c.last_address);
  exception when unique_violation then
    -- The index decides, not a read before: two edits may take one phone at the same moment.
    return jsonb_build_object('outcome', 'phone_taken');
  end;
  perform jobs.keep_saved_customer(c.business_id, c.id,
                                   array(select jsonb_object_keys(edit.changes)));
  return customers.by_id(c.business_id, c.id) || jsonb_build_object('outcome', 'edited');
end
$$;
revoke execute on function customers.edit(uuid, uuid, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function customers.edit(uuid, uuid, jsonb) to jovi_api;
