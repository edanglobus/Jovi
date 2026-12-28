-- B923: a board row also says where, the price told, how long and how it was paid, for the new Today.
-- Spec: agent-os/specs/2026-12-28-1400-servlex-look
-- Functions only. Every field from before stays; the API version before this one drops the new keys.

-- As 20261227231000, plus `address`, `quoted_price_cents`, `duration_minutes` and `payment_method`. The address
-- follows the name: only with customer.view, and gone once the customer is erased. The customer's phone stays out:
-- the board is read every few seconds, a call reads its one job.
create or replace function jobs.board_row(saved jobs.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', saved.id, 'number', saved.number, 'status', saved.status, 'urgent', saved.urgent,
    'scheduled_at', saved.scheduled_at,
    'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon) from jobs.job_types t
                  where t.business_id = saved.business_id and t.id = saved.job_type_id),
    'customer_name', seen.contact ->> 'name',
    'address', case when seen.contact is not null then saved.address end,
    'tech_id', saved.tech_id,
    'tech_name', case when saved.tech_id is not null
                      then identity.member_name(saved.business_id, saved.tech_id) end,
    'since', case when saved.closed_at is not null then saved.closed_at
                  when saved.tech_id is not null then saved.status_changed_at
                  else saved.created_at end,
    'offered_to', case when saved.status = 'offered'
                       then cardinality(dispatch.open_offer_tech_ids(saved.business_id, saved.id))
                       else 0 end,
    'quoted_price_cents', saved.quoted_price_cents,
    'duration_minutes', saved.duration_minutes,
    'amount_cents', case when saved.status = 'done' then saved.amount_cents end,
    'tax_cents', case when saved.status = 'done' then coalesce(saved.tax_cents, 0) end,
    'payment_method', case when saved.status = 'done' then saved.payment_method end)
  from (select case when platform.can(saved.business_id, 'customer.view')
                    then customers.contact_by_id(saved.business_id, saved.customer_id) end as contact
        -- Kept apart, or Postgres would ask twice for each row.
        offset 0) seen
$$;

-- As 20270103000000, plus `owed_jobs`: the jobs closed today whose sent invoice is not paid; null without job.close, as
-- nobody may tell then what is paid.
create or replace function jobs.board(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  day_board jsonb;
begin
  if not platform.can(board.business, 'job.view_all') then
    raise exception 'only someone who sees every job reads the board'
      using errcode = 'insufficient_privilege';
  end if;
  day_board := jobs.board_at(board.business, now());
  return day_board || jobs.today_at(board.business, now())
    || jsonb_build_object('unpaid', jobs.unpaid_waiting(board.business, now()),
                          'coming_up', jobs.coming_up(board.business, now()),
                          'left_today', jobs.left_today(board.business, now()),
                          'owed_jobs', case when not platform.can(board.business, 'job.close') then null
                            when jsonb_array_length(day_board -> 'closed') = 0 then '[]'::jsonb
                            else (select coalesce(jsonb_agg(u.job_id), '[]') from jobs.my_unpaid_invoices(board.business) u
                                   where u.job_id in (select (r ->> 'id')::uuid
                                                        from jsonb_array_elements(day_board -> 'closed') r)) end);
end
$$;
