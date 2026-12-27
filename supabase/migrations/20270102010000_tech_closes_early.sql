-- A tech closes their own job without tapping Arrived (B803): On my way and Arrived help, they are not a must.
-- Spec: agent-os/specs/2026-12-26-2300-location-per-tech

set local lock_timeout = '5s';

-- `sees_all` no longer matters. It stays: the callers are the same, and the API still running uses them.
create or replace function jobs.can_close_done(status text, sees_all boolean) returns boolean
language sql immutable set search_path = '' as $$
  select can_close_done.status in ('accepted', 'on_the_way', 'arrived')
$$;

-- A close from Arrived plans a review request, as before. So does the job's own tech who skipped Arrived:
-- they did the job. An owner's early close plans none (#770).
create function jobs.close_asks_review(done jobs.job_events) returns boolean
language sql stable set search_path = '' as $$
  select jobs.close_tells_customer(done.from_status)
      or (exists (select 1 from jobs.jobs j
                   where j.business_id = done.business_id and j.id = done.job_id
                     and j.tech_id = done.user_id)
          and not platform.person_can(done.user_id, done.business_id, 'job.view_all'))
$$;

comment on function jobs.close_tells_customer(text) is
  'Was the job closed from Arrived? Asked only by jobs.close_asks_review, which decides on the review request.';

-- From 20261229130000 (nothing for a copy), now it asks the rule itself: a trigger's `when` can't read the job.
create or replace function jobs.plan_review_request() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not jobs.is_copy(new.business_id, new.job_id) and jobs.close_asks_review(new) then
    perform messaging.plan_review_request(
      new.business_id, new.job_id,
      coalesce((select j.closed_at from jobs.jobs j
                 where j.business_id = new.business_id and j.id = new.job_id),
               new.occurred_at));
  end if;
  return null;
end
$$;
create or replace trigger plan_review_request after insert on jobs.job_events
  for each row when (new.to_status = 'done') execute function jobs.plan_review_request();

revoke execute on function jobs.close_asks_review(jobs.job_events)
  from public, anon, authenticated, service_role, jovi_api;

-- The page of a job link has no steps to skip: it still closes only from Arrived, as 20261228150000 said.
create or replace function dispatch.close_view_job_link(token_hash bytea, cookie_hash bytea) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  held record;
  link dispatch.job_links;
  close_view jsonb;
begin
  -- A missing cookie is no error: the view says it is another browser.
  perform dispatch.check_page_call(
    array[close_view_job_link.token_hash] || array_remove(array[close_view_job_link.cookie_hash], null));
  select * into held from dispatch.hold_link(
    close_view_job_link.token_hash, close_view_job_link.cookie_hash, array['taken']);
  if held.view ->> 'state' = 'taken' then
    if held.view -> 'job' ->> 'status' = 'arrived' then
      link := held.link;
      close_view := jobs.close_view_as(link.business_id, link.job_id, link.tech_id, 'done');
    else
      close_view := jsonb_build_object('outcome', 'illegal');
    end if;
  end if;
  return held.view || jsonb_build_object('close', close_view);
end
$$;

create or replace function dispatch.close_job_link(token_hash bytea, cookie_hash bytea, money jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  held record;
  link dispatch.job_links;
begin
  perform dispatch.check_page_call(
    array[close_job_link.token_hash] || array_remove(array[close_job_link.cookie_hash], null));
  if jsonb_typeof(close_job_link.money) is distinct from 'object' then
    raise exception 'a close needs its money' using errcode = 'invalid_parameter_value';
  end if;
  select * into held from dispatch.hold_link(
    close_job_link.token_hash, close_job_link.cookie_hash, array['taken']);
  -- A job never goes back from Arrived, so this holds until the close takes the row.
  if held.view ->> 'state' <> 'taken' or held.view -> 'job' ->> 'status' is distinct from 'arrived' then
    return held.view;
  end if;
  link := held.link;
  perform jobs.close_job_as(link.business_id, link.job_id, link.tech_id, 'done', close_job_link.money, null);
  return dispatch.link_view(link, close_job_link.cookie_hash);
end
$$;
