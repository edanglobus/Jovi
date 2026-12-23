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

-- The fields the owner saved after this add: an undo of another add never fills them from this one.
-- An add made after the save starts empty, so its values may fill an empty field as before.
-- The check is validated in 20261223230100.
alter table jobs.tech_adds add column owner_saved text[] not null default '{}';
alter table jobs.tech_adds add constraint tech_adds_owner_saved_check
  check (owner_saved <@ array['name', 'last_address', 'email']) not valid;
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.tech_adds', 'owner_saved', false);

-- Door of jobs: what the owner saved is theirs now, so an undo of a tech's add (B435) keeps those
-- fields, never brings an older typed value back, and keeps the customer even when only the phone
-- was saved. As jobs.keep_saved_email, but also when the add made the customer. The caller holds the
-- customer. Granted to no one.
create function jobs.keep_saved_customer(business uuid, customer uuid, fields text[]) returns void
language sql set search_path = '' as $$
  update jobs.tech_adds a
     set customer_made = false,
         filled = array(select f from unnest(a.filled) f where f <> all (keep_saved_customer.fields)),
         owner_saved = array(select f from unnest(array['name', 'last_address', 'email']) f
                              where f = any (a.owner_saved || keep_saved_customer.fields))
    from jobs.jobs j
   where j.business_id = keep_saved_customer.business and j.customer_id = keep_saved_customer.customer
     and a.business_id = j.business_id and a.job_id = j.id
     -- Nothing new writes nothing. An undone add has no typed value left.
     and (a.customer_made or a.filled && keep_saved_customer.fields
          or (a.undone_at is null
              and exists (select 1 from unnest(array['name', 'last_address', 'email']) f
                           where f = any (keep_saved_customer.fields) and f <> all (a.owner_saved))))
$$;
revoke execute on function jobs.keep_saved_customer(uuid, uuid, text[])
  from public, anon, authenticated, service_role;

-- As 20261223213300, but a field the owner saved since an add is not filled from that add.
create or replace function jobs.remove_added_job(business uuid, job uuid) returns void
language plpgsql set search_path = '' as $$
declare
  was jobs.jobs;
  added jobs.tech_adds;
  owner_used boolean;
  filled jsonb;
  refill jsonb;
  refill_from jsonb;
  went text[];
begin
  select * into was from jobs.jobs j
   where j.business_id = remove_added_job.business and j.id = remove_added_job.job;
  -- Before every read below: a new job or another undo for this customer is seen whole or waits.
  perform customers.lock_customer(was.business_id, was.customer_id);
  select * into added from jobs.tech_adds a
   where a.business_id = remove_added_job.business and a.job_id = remove_added_job.job;

  update jobs.jobs j
     set deleted_at = now(), address = 'erased', notes = null, custom_fields = '{}'
   where j.id = was.id;
  delete from jobs.job_places p where p.business_id = was.business_id and p.job_id = was.id;
  perform files.remove_job_files(was.business_id, was.id);
  update jobs.tech_adds a
     set customer_name = null, customer_address = null, customer_email = null, undone_at = now()
   where a.id = added.id;

  -- The owner made a job for them since: the same name typed again is the owner's now. By number, the
  -- order they were saved in: created_at is when a call began, before it waited.
  owner_used := exists (
    select 1 from jobs.jobs j
     where j.business_id = was.business_id and j.customer_id = was.customer_id
       and j.deleted_at is null and j.number > was.number
       and not exists (select 1 from jobs.tech_adds a
                        where a.business_id = j.business_id and a.job_id = j.id));
  select coalesce(jsonb_object_agg(v.key, v.value), '{}') into filled
    from (values ('name', added.customer_name), ('last_address', added.customer_address),
                 ('email', added.customer_email)) v(key, value)
   where v.key = any (added.filled) and not owner_used;
  -- As if this add never was: the oldest other add that typed a field would have filled it. Left
  -- empty, the next answer would tell a new customer from a known one.
  select coalesce(jsonb_object_agg(o.key, o.value), '{}'),
         coalesce(jsonb_object_agg(o.key, o.id), '{}')
    into refill, refill_from
    from (select distinct on (v.key) v.key, v.value, a.id
            from jobs.jobs j
            join jobs.tech_adds a on a.business_id = j.business_id and a.job_id = j.id
           cross join lateral (values ('name', a.customer_name), ('last_address', a.customer_address),
                                      ('email', a.customer_email)) v(key, value)
           where j.business_id = was.business_id and j.customer_id = was.customer_id
             and j.deleted_at is null and v.value is not null
             -- The owner changed or cleared it after that add: it must not come back.
             and v.key <> all (a.owner_saved)
           order by v.key, j.number) o;
  went := customers.unfill_for_job(
    was.business_id, was.customer_id, filled, refill,
    -- Only a customer an add made, with no job left.
    remove_empty => exists (
        select 1 from jobs.tech_adds a
          join jobs.jobs j on j.business_id = a.business_id and j.id = a.job_id
         where j.business_id = was.business_id and j.customer_id = was.customer_id and a.customer_made)
      and not exists (
        select 1 from jobs.jobs j
         where j.business_id = was.business_id and j.customer_id = was.customer_id
           and j.deleted_at is null));
  -- Its own undo takes them away again.
  update jobs.tech_adds a set filled = a.filled || o.keys
    from (select f.value::uuid as id, array_agg(f.key) as keys
            from jsonb_each_text(refill_from) f where f.key = any (went) group by f.value) o
   where a.id = o.id;
end
$$;

-- As 20261223213200, but an email typed after the owner's save counts as new.
create or replace function jobs.save_customer_email(business uuid, job uuid, email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved jobs.jobs;
  customer jsonb;
begin
  select * into saved from jobs.jobs j
   where j.id = save_customer_email.job and j.business_id = save_customer_email.business
     and j.deleted_at is null;
  if not (platform.can(save_customer_email.business, 'job.create')
          or (found and saved.status = 'done' and saved.closed_by = auth.uid()
              and saved.closed_at > now() - interval '24 hours'
              and platform.can(save_customer_email.business, 'job.close'))) then
    raise exception 'only someone who creates jobs or closed this job can save the email'
      using errcode = 'insufficient_privilege';
  end if;
  if saved.id is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- A tech who added the job (B435): their email fills only an empty one, else adding a job would let
  -- them change any customer's. It counts as typed, and the answer is the same either way.
  if exists (select 1 from jobs.my_typed_contacts() t
              where t.business_id = saved.business_id and t.job_id = saved.id) then
    -- An undo of another add may be emptying the email right now, or an erase just took them.
    if not customers.lock_customer(saved.business_id, saved.customer_id) then
      return jsonb_build_object('outcome', 'not_found');
    end if;
    -- Typed now, so after anything the owner saved: another add's undo may fill an empty email with it.
    update jobs.tech_adds a
       set customer_email = save_customer_email.email,
           owner_saved = array_remove(a.owner_saved, 'email')
     where a.business_id = saved.business_id and a.job_id = saved.id
       and save_customer_email.email is not null;
    perform customers.fill_email(saved.business_id, saved.customer_id, save_customer_email.email);
    perform jobs.keep_saved_email(saved.business_id, saved.customer_id, save_customer_email.email);
    return jsonb_build_object('outcome', 'saved');
  end if;
  customer := customers.set_email(saved.business_id, saved.customer_id, save_customer_email.email);
  if customer is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  perform jobs.keep_saved_email(saved.business_id, saved.customer_id, save_customer_email.email);
  if not platform.can(save_customer_email.business, 'customer.view') then
    return jsonb_build_object('outcome', 'saved');
  end if;
  return jsonb_build_object('outcome', 'saved', 'customer', customer);
end
$$;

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
