-- B1002: filters, orders and kept mixes on the Customers list. Spec: agent-os/specs/2027-01-02-0010-customer-filters

-- What jobs say of customers, asked by the customers module. Granted to no one. ------------------

-- What each of these customers still owes, tax too; 0 when the price is not known yet. Nothing owed: no row, and no
-- row at all for who doesn't see every job, as in ledger.jobs_to_settle. `offset 0`: only their jobs are priced.
create function jobs.customer_owes(business uuid, ids uuid[])
returns table (customer_id uuid, owes_cents bigint)
language sql stable set search_path = '' as $$
  select j.customer_id, coalesce(sum((n.owed ->> 'total_cents')::bigint), 0)::bigint
    from jobs.unpaid_closes c
    join jobs.jobs j on j.business_id = c.business_id and j.id = c.job_id and j.deleted_at is null
    cross join lateral (select jobs.not_paid(j) as owed offset 0) n
   where c.business_id = customer_owes.business and c.paid_at is null
     and j.customer_id = any (customer_owes.ids) and j.status = 'done' and n.owed is not null
     and (select platform.can(customer_owes.business, 'job.view_all'))
   group by j.customer_id
$$;

-- Which of them have a job still open.
create function jobs.customers_coming_up(business uuid, ids uuid[]) returns setof uuid
language sql stable set search_path = '' as $$
  select distinct j.customer_id from jobs.jobs j
   where j.business_id = customers_coming_up.business and j.customer_id = any (customers_coming_up.ids)
     and j.deleted_at is null and j.status not in ('done', 'canceled')
$$;

-- Which of them have one job, not canceled, with one of each list; a null list asks nothing. A job type stands for
-- every version of it. A tech is only for who sees every job: for anyone else it finds nobody.
create function jobs.customers_with_job(business uuid, ids uuid[], job_types uuid[], cities text[], techs uuid[])
returns setof uuid
language plpgsql stable set search_path = '' as $$
declare
  versions uuid[];
  lower_cities text[];
begin
  if customers_with_job.techs is not null and not platform.can(customers_with_job.business, 'job.view_all') then
    return;
  end if;
  if customers_with_job.job_types is not null then
    versions := array(
      select t.id from jobs.latest_job_types(customers_with_job.business) t
       where t.latest_id in (select p.latest_id from jobs.latest_job_types(customers_with_job.business) p
                              where p.id = any (customers_with_job.job_types)));
  end if;
  lower_cities := array(select lower(c) from unnest(customers_with_job.cities) c);
  return query
    select distinct j.customer_id from jobs.jobs j
     where j.business_id = customers_with_job.business and j.customer_id = any (customers_with_job.ids)
       and j.deleted_at is null and j.status <> 'canceled'
       and (customers_with_job.job_types is null or j.job_type_id = any (versions))
       and (customers_with_job.techs is null or j.tech_id = any (customers_with_job.techs))
       and (customers_with_job.cities is null
            or exists (select 1 from jobs.job_places p
                        where p.business_id = j.business_id and p.job_id = j.id
                          and lower(p.city) = any (lower_cities)));
end
$$;

-- What there is to pick from: the types, cities and techs of jobs that are not canceled.
create function jobs.customer_filter_choices(business uuid) returns jsonb
language sql stable set search_path = '' as $$
  with live as (
    select j.id, j.job_type_id, j.tech_id from jobs.jobs j
     where j.business_id = customer_filter_choices.business and j.customer_id is not null
       -- A passed job's customer is in no list, so it would be a choice that finds nobody.
       and not j.is_copy and j.deleted_at is null and j.status <> 'canceled'
  )
  select jsonb_build_object(
    'job_types', (
      select coalesce(jsonb_agg(jsonb_build_object('id', t.latest_id, 'name', t.latest_name)
                                order by t.latest_name, t.latest_id), '[]')
        from (select distinct l.latest_id, l.latest_name
                from jobs.latest_job_types(customer_filter_choices.business) l
               where l.id in (select live.job_type_id from live)) t),
    -- The 50 with the most jobs; one city typed two ways is one.
    'cities', (
      select coalesce(jsonb_agg(c.city order by c.city), '[]')
        from (select min(p.city) as city
                from live join jobs.job_places p
                  on p.business_id = customer_filter_choices.business and p.job_id = live.id
               where p.city is not null
               group by lower(p.city) order by count(*) desc, 1 limit 50) c),
    'techs', (
      select coalesce(jsonb_agg(jsonb_build_object('id', t.tech_id, 'name', t.name) order by t.name, t.tech_id), '[]')
        from (select w.tech_id, identity.member_name(customer_filter_choices.business, w.tech_id) as name
                from (select distinct live.tech_id from live where live.tech_id is not null) w
               where platform.can(customer_filter_choices.business, 'job.view_all')) t
       where t.name is not null))
$$;

-- The list ---------------------------------------------------------------------------------------

-- The first and the last day a ready choice stands for; null: no end on that side.
create function customers.last_job_days(choice text, today date)
returns table (from_day date, to_day date)
language sql immutable set search_path = '' as $$
  select case last_job_days.choice
           when 'this_month' then date_trunc('month', last_job_days.today)::date
           when 'last_month' then (date_trunc('month', last_job_days.today) - interval '1 month')::date end,
         case last_job_days.choice
           when 'this_month' then (date_trunc('month', last_job_days.today) + interval '1 month - 1 day')::date
           when 'last_month' then (date_trunc('month', last_job_days.today) - interval '1 day')::date
           when 'over_6_months' then (last_job_days.today - interval '6 months')::date - 1
           when 'over_year' then (last_job_days.today - interval '1 year')::date - 1 end
$$;

-- The customers of one business that fit `filters` (contract customerFiltersSchema, snake case). Each part
-- asked makes the list shorter, the cheap ones first; a part left out costs nothing.
create function customers.filtered_ids(business uuid, filters jsonb) returns uuid[]
language plpgsql stable set search_path = '' as $$
declare
  ids uuid[];
  zone text := identity.business_time_zone(filtered_ids.business);
  first_day date;
  last_day date;
begin
  ids := array(
    select c.id from customers.customers c
     where c.business_id = filtered_ids.business and c.deleted_at is null and not c.passed
       and c.job_count >= coalesce((filters #>> '{job_count,from}')::integer, 0)
       and (filters #>> '{job_count,to}' is null or c.job_count <= (filters #>> '{job_count,to}')::integer));
  if filters ? 'last_job' then
    if jsonb_typeof(filters -> 'last_job') = 'string' then
      select d.from_day, d.to_day into first_day, last_day
        from customers.last_job_days(filters ->> 'last_job', (now() at time zone zone)::date) d;
    else
      first_day := (filters #>> '{last_job,from}')::date;
      last_day := (filters #>> '{last_job,to}')::date;
    end if;
    ids := array(
      select s.customer_id from jobs.customer_last_start(filtered_ids.business, ids) s
       where (first_day is null or (s.start at time zone zone)::date >= first_day)
         and (last_day is null or (s.start at time zone zone)::date <= last_day));
  end if;
  if filters ? 'job_type_ids' or filters ? 'cities' or filters ? 'tech_ids' then
    ids := array(select jobs.customers_with_job(filtered_ids.business, ids,
      case when filters ? 'job_type_ids'
           then array(select v::uuid from jsonb_array_elements_text(filters -> 'job_type_ids') v) end,
      case when filters ? 'cities' then array(select jsonb_array_elements_text(filters -> 'cities')) end,
      case when filters ? 'tech_ids'
           then array(select v::uuid from jsonb_array_elements_text(filters -> 'tech_ids') v) end));
  end if;
  if filters ? 'paid_cents' then
    ids := array(
      select i.id from unnest(ids) i(id)
        left join jobs.customer_spent(filtered_ids.business, ids) s on s.customer_id = i.id
       where coalesce(s.spent_cents, 0) >= coalesce((filters #>> '{paid_cents,from}')::bigint, 0)
         and (filters #>> '{paid_cents,to}' is null
              or coalesce(s.spent_cents, 0) <= (filters #>> '{paid_cents,to}')::bigint));
  end if;
  if filters ? 'owes_cents' then
    ids := array(
      select i.id from unnest(ids) i(id)
        left join jobs.customer_owes(filtered_ids.business, ids) o on o.customer_id = i.id
       where coalesce(o.owes_cents, 0) >= coalesce((filters #>> '{owes_cents,from}')::bigint, 0)
         and (filters #>> '{owes_cents,to}' is null
              or coalesce(o.owes_cents, 0) <= (filters #>> '{owes_cents,to}')::bigint));
  end if;
  if filters ? 'standing' then
    ids := array(
      select c from jobs.customers_coming_up(filtered_ids.business, ids) c
       where filters -> 'standing' ? 'coming_up'
      union
      select o.customer_id from jobs.customer_owes(filtered_ids.business, ids) o
       where filters -> 'standing' ? 'not_paid');
  end if;
  return ids;
end
$$;

-- The one read of the list. `sort`: saved, last_job, last_job_oldest, name, jobs, jobs_fewest, paid, paid_least or
-- owes. `after_at` and `after_id` are the last row of the page before, `at` as it was answered: a time, a name or a
-- number, by the sort. Rows stand by (time, number, name, id); what the sort does not use is the same in all.
create function customers.list(
  business uuid, term text, digits text, after_at text, after_id uuid, page_size integer, sort text, filters jsonb)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  targets uuid[];
  pattern text;
  kept uuid[];
  by_time boolean := list.sort in ('saved', 'last_job');
  by_name boolean := list.sort = 'name';
  by_number boolean := not by_time and not by_name;
  after_time timestamptz := case when by_time then list.after_at::timestamptz end;
  after_number numeric := case when by_number then list.after_at::numeric end;
  answer jsonb;
begin
  if list.business is null then
    targets := platform.my_business_ids_with('customer.view');
  elsif platform.can(list.business, 'customer.view') then
    targets := array[list.business];
  else
    -- Same answer for another business and for a member without the action.
    raise exception 'only someone who sees customers can list them'
      using errcode = 'insufficient_privilege';
  end if;
  if list.term is not null then
    pattern := platform.like_contains(list.term);
  end if;
  if list.filters is not null then
    kept := array(select unnest(customers.filtered_ids(b, list.filters)) from unnest(targets) b);
  end if;

  with matched as (
    select c.* from customers.customers c
     where c.business_id = any (targets) and c.deleted_at is null and not c.passed
       and (list.filters is null or c.id in (select unnest(kept)))
       and (list.term is null
            or c.name ilike pattern or c.company ilike pattern or c.last_address ilike pattern
            or exists (select 1 from jsonb_array_elements(c.properties) p
                        where p ->> 'address' ilike pattern or p ->> 'label' ilike pattern)
            or (list.digits is not null and c.phone like platform.like_contains(list.digits)))
  ),
  -- Every matched customer, once per business: the page can be cut only after the order is known.
  groups as (
    select m.business_id, array_agg(m.id) as ids from matched m group by m.business_id
  ),
  started as (
    select l.customer_id, l.start
      from (select * from groups where list.sort in ('last_job', 'last_job_oldest')) g,
           lateral jobs.customer_last_start(g.business_id, g.ids) l
  ),
  numbered as (
    select s.customer_id, s.spent_cents as cents
      from (select * from groups where list.sort in ('paid', 'paid_least')) g,
           lateral jobs.customer_spent(g.business_id, g.ids) s
    union all
    select o.customer_id, o.owes_cents
      from (select * from groups where list.sort = 'owes') g,
           lateral jobs.customer_owes(g.business_id, g.ids) o
  ),
  placed as (
    select m.*,
           case when by_time then coalesce(s.start, m.created_at) else timestamptz 'epoch' end as at_time,
           case list.sort
             when 'last_job_oldest' then -(extract(epoch from coalesce(s.start, m.created_at)) * 1000000)::bigint
             when 'jobs' then m.job_count
             when 'jobs_fewest' then -m.job_count
             when 'paid' then coalesce(n.cents, 0)
             when 'paid_least' then -coalesce(n.cents, 0)
             -- Who owes nothing comes after a job with no price yet.
             when 'owes' then coalesce(n.cents, -1)
             else 0 end as at_number,
           case when by_name then lower(coalesce(m.name, m.company, m.phone)) else '' end as at_name
      from matched m
      left join started s on s.customer_id = m.id
      left join numbered n on n.customer_id = m.id
  ),
  page as (
    select m.* from placed m
     where list.after_at is null
        or (by_time and (m.at_time, m.id) < (after_time, list.after_id))
        or (by_number and (m.at_number, m.id) < (after_number, list.after_id))
        or (by_name and (m.at_name > list.after_at
                         or (m.at_name = list.after_at and m.id < list.after_id)))
     order by m.at_time desc, m.at_number desc, m.at_name, m.id desc
     limit least(greatest(list.page_size, 1), 101)
  ),
  shown as (
    select p.business_id, array_agg(p.id) as ids from page p group by p.business_id
  ),
  -- Materialized: each is read once for the page, not again for every row.
  spent as materialized (
    select s.* from shown g, lateral jobs.customer_spent(g.business_id, g.ids) s
  ),
  owes as materialized (
    select o.* from shown g, lateral jobs.customer_owes(g.business_id, g.ids) o
  ),
  last_job as materialized (
    select l.* from shown g, lateral jobs.customer_last_job(g.business_id, g.ids) l
  )
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', p.id, 'business_id', p.business_id, 'name', p.name, 'company', p.company,
                'phone', p.phone,
                'past_job_count', p.job_count,
                'spent_cents', coalesce((select s.spent_cents from spent s where s.customer_id = p.id), 0),
                'owes_cents', (select o.owes_cents from owes o where o.customer_id = p.id),
                'last_address', p.last_address,
                'last_job', (select jsonb_build_object('start', l.start, 'job_type', l.job_type)
                               from last_job l where l.customer_id = p.id),
                'created_at', p.created_at,
                'at', case when by_time then to_jsonb(p.at_time)
                           when by_name then to_jsonb(p.at_name)
                           else to_jsonb(p.at_number::text) end)
              order by p.at_time desc, p.at_number desc, p.at_name, p.id desc), '[]') from page p),
    'total', (select count(*) from matched))
    into answer;
  return answer;
end
$$;

-- The same list for the API that still runs while this one goes out. Drop it in a later release.
create or replace function customers.search(business uuid, term text, digits text, after_created timestamptz, after_id uuid, page_size integer, by_last_job boolean default null)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select customers.list(search.business, search.term, search.digits,
                        search.after_created::text, search.after_id, search.page_size,
                        case when search.by_last_job then 'last_job' else 'saved' end, null)
$$;

-- What the Filters panel offers, for one business or all where the caller sees customers.
create function customers.filter_choices(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  targets uuid[];
begin
  if filter_choices.business is null then
    targets := platform.my_business_ids_with('customer.view');
  elsif platform.can(filter_choices.business, 'customer.view') then
    targets := array[filter_choices.business];
  else
    raise exception 'only someone who sees customers can filter them'
      using errcode = 'insufficient_privilege';
  end if;
  return (
    with found as (select jobs.customer_filter_choices(b) as c from unnest(targets) b)
    select jsonb_build_object(
      'job_types', (select coalesce(jsonb_agg(v order by v ->> 'name', v ->> 'id'), '[]')
                      from found, jsonb_array_elements(c -> 'job_types') v),
      'cities', (select coalesce(jsonb_agg(v order by v), '[]')
                   from (select min(x) as v from found, jsonb_array_elements_text(c -> 'cities') x
                          group by lower(x)) one),
      'techs', (select coalesce(jsonb_agg(v order by v ->> 'name', v ->> 'id'), '[]')
                  from (select distinct x as v from found, jsonb_array_elements(c -> 'techs') x) one)));
end
$$;

-- The kept mixes: the sets of B153, now with the page they are for --------------------------------

alter table jobs.saved_filters
  add column page text not null default 'jobs',
  add constraint saved_filters_page_known check (page in ('jobs', 'customers')) not valid;
insert into audit.columns (table_name, column_name, personal) values ('jobs.saved_filters', 'page', false);

-- The caller's sets of one page, as jobs.list_saved_filters answered them. Who may ask is checked by the callers.
create function jobs.filter_sets(business uuid, page text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('outcome', 'ok', 'saved_filters',
    coalesce(jsonb_agg(jobs.saved_filter_json(f) order by f.updated_at desc, f.id), '[]'::jsonb))
    from jobs.saved_filters f
   where f.business_id = filter_sets.business and f.user_id = auth.uid()
     and f.page = filter_sets.page and f.deleted_at is null
$$;

-- As jobs.save_filters of 20261215110000, for one page: 20 sets each.
create function jobs.save_filter_set(business uuid, page text, name text, filters jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  me uuid := auth.uid();
  saved jobs.saved_filters;
begin
  -- One save at a time per person, business and page, so the cap holds under parallel saves.
  perform pg_advisory_xact_lock(hashtextextended('jobs.saved_filters:' || save_filter_set.business
                                                 || ':' || me || ':' || save_filter_set.page, 0));
  update jobs.saved_filters f
     set name = save_filter_set.name, filters = save_filter_set.filters, updated_at = clock_timestamp()
   where f.business_id = save_filter_set.business and f.user_id = me and f.page = save_filter_set.page
     and lower(f.name) = lower(save_filter_set.name) and f.deleted_at is null
  returning f.* into saved;
  if saved.id is null then
    -- 20 = MAX_SAVED_FILTERS in @jovi/shared.
    if (select count(*) from jobs.saved_filters f
         where f.business_id = save_filter_set.business and f.user_id = me
           and f.page = save_filter_set.page and f.deleted_at is null) >= 20 then
      return jsonb_build_object('outcome', 'too_many');
    end if;
    insert into jobs.saved_filters (business_id, user_id, page, name, filters, created_at, updated_at)
    values (save_filter_set.business, me, save_filter_set.page, save_filter_set.name, save_filter_set.filters,
            clock_timestamp(), clock_timestamp())
    returning * into saved;
  end if;
  return jsonb_build_object('outcome', 'ok', 'saved_filter', jobs.saved_filter_json(saved));
end
$$;

create or replace function jobs.list_saved_filters(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  -- coalesce: a null business makes the test null, and null must refuse, not skip the check.
  if not coalesce(list_saved_filters.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jobs.filter_sets(list_saved_filters.business, 'jobs');
end
$$;

create or replace function jobs.save_filters(business uuid, name text, filters jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(save_filters.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jobs.save_filter_set(save_filters.business, 'jobs', save_filters.name, save_filters.filters);
end
$$;

-- The same two for Customers, for who sees customers there.
create function customers.list_saved_filters(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(platform.can(list_saved_filters.business, 'customer.view'), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jobs.filter_sets(list_saved_filters.business, 'customers');
end
$$;

create function customers.save_filters(business uuid, name text, filters jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(platform.can(save_filters.business, 'customer.view'), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jobs.save_filter_set(save_filters.business, 'customers', save_filters.name, save_filters.filters);
end
$$;

-- Every role first: Supabase's default privileges grant a new function to more than public.
revoke execute on function
  jobs.customer_owes(uuid, uuid[]), jobs.customers_coming_up(uuid, uuid[]),
  jobs.customers_with_job(uuid, uuid[], uuid[], text[], uuid[]), jobs.customer_filter_choices(uuid),
  jobs.filter_sets(uuid, text), jobs.save_filter_set(uuid, text, text, jsonb),
  customers.last_job_days(text, date), customers.filtered_ids(uuid, jsonb),
  customers.list(uuid, text, text, text, uuid, integer, text, jsonb), customers.filter_choices(uuid),
  customers.list_saved_filters(uuid), customers.save_filters(uuid, text, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function
  customers.list(uuid, text, text, text, uuid, integer, text, jsonb), customers.filter_choices(uuid),
  customers.list_saved_filters(uuid), customers.save_filters(uuid, text, jsonb)
  to jovi_api;
