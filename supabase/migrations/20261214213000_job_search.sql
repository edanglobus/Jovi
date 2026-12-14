-- B24: the job list with search and filters (F10).
-- Spec: agent-os/specs/2026-12-14-2130-search-filters

-- `term` as an ILIKE "contains" pattern with \, % and _ matched as text (the default escape \).
-- One place for the escaping both search functions need.
create function platform.like_contains(term text) returns text
language sql immutable set search_path = '' as $$
  select '%' || replace(replace(replace(like_contains.term, '\', '\\'), '%', '\%'), '_', '\_') || '%'
$$;

revoke execute on function platform.like_contains(text) from public, anon, authenticated, service_role;

-- Indexes for this search: 20261214213100_job_search_indexes.sql (own file, see migrations.md).

-- Customers door for the job search: live customers of one business whose name holds `term`
-- (any case, % and _ as text), or whose phone holds `digits` (null: no phone match). Reads
-- one business through the customers_business_phone index prefix. Not a definer and granted
-- to no one: only definer functions (jobs.search_jobs) call it. The pattern sits in a subquery
-- so it is built once, not once per customer (set search_path stops Postgres inlining it).
create function customers.search_ids(business uuid, term text, digits text) returns setof uuid
language sql stable set search_path = '' as $$
  select c.id from customers.customers c
   where c.business_id = search_ids.business and c.deleted_at is null
     and ((search_ids.term is not null
           and c.name ilike (select platform.like_contains(search_ids.term)))
       or (search_ids.digits is not null and c.phone like '%' || search_ids.digits || '%'))
$$;

revoke execute on function customers.search_ids(uuid, text, text)
  from public, anon, authenticated, service_role;

-- The job list (F10), run as the caller. Businesses: the caller's live ones, or only
-- `business` (42501 when the caller is not live in it). Per business, job.view_all sees every
-- live job, job.update_status only jobs the caller holds, anyone else none. Customer name and
-- address show with customer.view, or on the caller's own job until 24 h (TECH_CONTACT_HOURS)
-- after close; the search text matches only through what the caller sees. Amount and payment
-- filters match done jobs only. jit off: the per-row calls (jobs.job_start) price the plan over
-- jit_above_cost, and compiling took seconds on a cold CI runner for a query of a few ms. Answers {items: up to page_size jobs after (after_start,
-- after_id), newest start first; totals: one per business with a match, over every page}.
create function jobs.search_jobs(
  business uuid, term text, statuses text[], tech_ids uuid[], job_type_ids uuid[], customer uuid,
  methods text[], min_cents integer, max_cents integer, from_at timestamptz, to_at timestamptz,
  after_start timestamptz, after_id uuid, page_size integer
) returns jsonb
language plpgsql stable security definer set search_path = '' set jit = off as $$
declare
  me uuid := auth.uid();
  targets uuid[];
  see_all uuid[] := platform.my_business_ids_with('job.view_all');
  see_customers uuid[] := platform.my_business_ids_with('customer.view');
  -- Own jobs need the live action for working them, as jobs.work_view does (a held job alone
  -- is not a right: the role may have lost it since).
  see_own uuid[] := platform.my_business_ids_with('job.update_status');
  pattern text;
  digits text;
  answer jsonb;
begin
  if search_jobs.business is null then
    targets := platform.my_business_ids();
  elsif search_jobs.business = any (platform.my_business_ids()) then
    targets := array[search_jobs.business];
  else
    raise exception 'not a member of this business' using errcode = 'insufficient_privilege';
  end if;
  if search_jobs.term is not null then
    pattern := platform.like_contains(search_jobs.term);
    digits := nullif(regexp_replace(search_jobs.term, '[^0-9]', '', 'g'), '');
    -- Keep in sync with PHONE_SEARCH_MIN_DIGITS (@jovi/shared; job-search.repo.test.ts checks).
    if length(digits) < 4 then
      digits := null;
    end if;
  end if;

  with found_customers as materialized (
    select t.b as business_id, ids.id
      from unnest(targets) t(b), customers.search_ids(t.b, search_jobs.term, digits) ids(id)
     where search_jobs.term is not null
  ),
  seen as (
    select j.*, jobs.job_start(j.scheduled_at, j.created_at) as start,
           (j.business_id = any (see_customers)
            -- Keep in sync with TECH_CONTACT_HOURS (@jovi/shared; job-search.repo.test.ts checks).
            or (j.tech_id = me and (j.closed_at is null or j.closed_at > now() - interval '24 hours')))
             as contact
      from jobs.jobs j
     where j.business_id = any (targets) and j.deleted_at is null
       and (j.business_id = any (see_all) or (j.tech_id = me and j.business_id = any (see_own)))
       and (search_jobs.statuses is null or j.status = any (search_jobs.statuses))
       and (search_jobs.tech_ids is null or j.tech_id = any (search_jobs.tech_ids))
       and (search_jobs.job_type_ids is null or j.job_type_id = any (search_jobs.job_type_ids))
       and (search_jobs.customer is null or j.customer_id = search_jobs.customer)
       and (search_jobs.methods is null
            or (j.status = 'done' and j.payment_method = any (search_jobs.methods)))
       and (search_jobs.min_cents is null
            or (j.status = 'done' and j.amount_cents >= search_jobs.min_cents))
       and (search_jobs.max_cents is null
            or (j.status = 'done' and j.amount_cents <= search_jobs.max_cents))
       and (search_jobs.from_at is null
            or jobs.job_start(j.scheduled_at, j.created_at) >= search_jobs.from_at)
       and (search_jobs.to_at is null
            or jobs.job_start(j.scheduled_at, j.created_at) < search_jobs.to_at)
  ),
  matched as (
    select s.* from seen s
     where search_jobs.term is null
        or (s.contact
            and (s.address ilike pattern or s.notes ilike pattern
                 or exists (select 1 from found_customers f
                             where f.business_id = s.business_id and f.id = s.customer_id)))
  ),
  page as (
    select m.* from matched m
     where search_jobs.after_start is null
        or (m.start, m.id) < (search_jobs.after_start, search_jobs.after_id)
     order by m.start desc, m.id desc
     limit least(greatest(search_jobs.page_size, 1), 101)
  )
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', p.id, 'business_id', p.business_id, 'status', p.status, 'urgent', p.urgent,
                'job_type', (select jsonb_build_object('name', t.name, 'icon', t.icon)
                               from jobs.job_types t
                              where t.business_id = p.business_id and t.id = p.job_type_id),
                'customer_id', p.customer_id,
                'customer_name', case when p.contact
                  then customers.contact_by_id(p.business_id, p.customer_id) ->> 'name' end,
                'address', case when p.contact then p.address end,
                'tech_id', p.tech_id,
                'tech_name', case when p.tech_id is not null
                  then identity.member_name(p.business_id, p.tech_id) end,
                'start', p.start, 'closed_at', p.closed_at,
                'amount_cents', case when p.status = 'done' then p.amount_cents end,
                'payment_method', case when p.status = 'done' then p.payment_method end)
              order by p.start desc, p.id desc), '[]') from page p),
    'totals', (select coalesce(jsonb_agg(jsonb_build_object(
                 'business_id', x.business_id, 'jobs', x.jobs, 'amount_cents', x.amount_cents)
               order by x.business_id), '[]')
                 from (select m.business_id, count(*) as jobs,
                              coalesce(sum(m.amount_cents) filter (where m.status = 'done'), 0) as amount_cents
                         from matched m group by m.business_id) x))
    into answer;
  return answer;
end
$$;

revoke execute on function jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[],
  integer, integer, timestamptz, timestamptz, timestamptz, uuid, integer)
  from public, anon, authenticated, service_role;
grant execute on function jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[],
  integer, integer, timestamptz, timestamptz, timestamptz, uuid, integer) to jovi_api;
