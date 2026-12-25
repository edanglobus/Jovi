-- An owner who does the job has no split (B641): all goes to the business.
-- Spec: agent-os/specs/2026-12-25-2300-owner-no-split
-- Jobs closed before keep their split. Same arguments and answers, one key more: the
-- percent stays as set, so an API from before this one splits as it did.

create or replace function identity.split_percents(business uuid, tech uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'tech_percent', m.tech_percent,
           'business_percent', b.default_tech_percent,
           'tech_owns', coalesce(r.key = 'owner', false))
    from identity.businesses b
    left join identity.memberships m
      on m.business_id = b.id and m.user_id = split_percents.tech and m.deleted_at is null
    left join identity.roles r on r.id = m.role_id
   where b.id = split_percents.business
$$;

-- An owner's booked job is all the business's, also with a percent on the job or its type.
create or replace function jobs.booked_in(business uuid, from_at timestamptz, to_at timestamptz)
returns table (start_at timestamptz, tech_id uuid, quoted_price_cents bigint, job_percent smallint,
               job_type_percent smallint, tech_percent smallint, customer_id uuid)
language sql stable set search_path = '' as $$
  select jobs.job_start(j.scheduled_at, j.created_at), j.tech_id, j.quoted_price_cents,
         case when (s.percents ->> 'tech_owns')::boolean then 0::smallint else j.job_percent end,
         jobs.job_type_percent(j.business_id, j.job_type_id),
         (s.percents ->> 'tech_percent')::smallint,
         j.customer_id
    from jobs.jobs j
    cross join lateral (select identity.split_percents(j.business_id, j.tech_id) as percents offset 0) s
   where j.business_id = booked_in.business and j.deleted_at is null
     and j.status not in ('done', 'canceled')
     and jobs.job_start(j.scheduled_at, j.created_at) >= booked_in.from_at
     and jobs.job_start(j.scheduled_at, j.created_at) < booked_in.to_at
$$;
