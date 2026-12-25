-- The owner sees which tech typed a customer's email (B596). Functions only.
-- Spec: agent-os/specs/2026-12-25-2000-customer-email-added-by

-- Door of jobs: the tech whose typed email an undo of another add put back at or after `since`; null
-- when none was. Read from the log, not from tech_adds.filled now: a later save of the same email
-- empties that. Granted to no one.
create function jobs.email_filled_by(business uuid, customer uuid, since timestamptz) returns uuid
language sql stable set search_path = '' as $$
  select a.added_by
    from jobs.jobs j
    join jobs.tech_adds a on a.business_id = j.business_id and a.job_id = j.id
    join audit.log l on l.business_id = a.business_id and l.row_id = a.id
   where j.business_id = email_filled_by.business and j.customer_id = email_filled_by.customer
     and l.action = 'jobs.tech_adds.update' and l.occurred_at >= email_filled_by.since
     and l.after -> 'filled' ? 'email' and not l.before -> 'filled' ? 'email'
   order by l.occurred_at desc
   limit 1
$$;

-- {name} of who typed the saved email, when they can't create jobs here now; the name is null once
-- they were erased. Null when the office typed it or there is none. Granted to no one.
create function customers.email_added_by(saved customers.customers) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('name', identity.member_name(saved.business_id, typed.by))
    from (select coalesce(jobs.email_filled_by(saved.business_id, saved.id, last.occurred_at),
                          last.actor_user_id) as by
            from (select l.actor_user_id, l.occurred_at from audit.log l
                   where l.business_id = saved.business_id and l.row_id = saved.id
                     and l.table_name = 'customers.customers' and 'email' = any (l.changed_columns)
                   order by l.occurred_at desc
                   limit 1) last) typed
   where saved.email is not null and typed.by is not null
     and not platform.person_can(typed.by, saved.business_id, 'job.create')
$$;

revoke execute on function
  jobs.email_filled_by(uuid, uuid, timestamptz), customers.email_added_by(customers.customers)
  from public, anon, authenticated, jovi_api, service_role;

-- As 20261223223000, plus email_added_by.
create or replace function customers.by_id(business uuid, customer uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  saved customers.customers;
begin
  if not platform.can(by_id.business, 'customer.view') then
    raise exception 'only someone who sees customers can open one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into saved from customers.customers c
   where c.id = by_id.customer and c.business_id = by_id.business and c.deleted_at is null;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found') || customers.answer(saved) || jsonb_build_object(
    'spent_cents', coalesce((select s.spent_cents
                               from jobs.customer_spent(saved.business_id, array[saved.id]) s), 0),
    'last_job', (select jsonb_build_object('start', l.start, 'job_type', l.job_type)
                   from jobs.customer_last_job(saved.business_id, array[saved.id]) l),
    'created_at', saved.created_at,
    'email_added_by', customers.email_added_by(saved));
end
$$;
