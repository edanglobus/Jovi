-- B153: saved job filter sets, each person's own records in one business (F10 "Saved filters").
-- Spec: agent-os/specs/2026-12-15-1025-search-extras

create table jobs.saved_filters (
  id uuid primary key default gen_random_uuid(),
  -- restrict: business data is never lost by a delete upstream (audit-and-delete.md).
  business_id uuid not null references identity.businesses (id) on delete restrict,
  user_id uuid not null references identity.users (id) on delete restrict,
  -- 1-60 characters, trimmed by the API (contract saveFilters).
  name text not null check (char_length(name) between 1 and 60),
  -- The sheet's picks (savedJobFiltersSchema): relative dates, never fixed ones. The API checks
  -- the shape; here only that it is an object.
  filters jsonb not null check (jsonb_typeof(filters) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
-- One live name per person and business, any case: a save under it replaces the set.
create unique index saved_filters_one_name on jobs.saved_filters (business_id, user_id, lower(name))
  where deleted_at is null;
-- Plain index for per-person reads in one business (every index leads with business_id).
create index saved_filters_user on jobs.saved_filters (business_id, user_id);
-- No set_updated_at trigger: save_filters sets updated_at itself with clock_timestamp(), so two
-- saves in one transaction still order (the list is "last changed first").

create trigger audit after insert or update or delete on jobs.saved_filters
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('jobs.saved_filters', 'id', false),
  ('jobs.saved_filters', 'business_id', false),
  ('jobs.saved_filters', 'user_id', false),
  ('jobs.saved_filters', 'name', true),
  ('jobs.saved_filters', 'filters', false),
  ('jobs.saved_filters', 'created_at', false),
  ('jobs.saved_filters', 'updated_at', false),
  ('jobs.saved_filters', 'deleted_at', false);

alter table jobs.saved_filters enable row level security;
grant select on jobs.saved_filters to authenticated;
grant select, insert, update, delete on jobs.saved_filters to service_role;
-- A person reads only their own sets, in businesses they are still active in.
create policy saved_filters_read on jobs.saved_filters for select to authenticated
  using (user_id = (select auth.uid())
         and business_id = any ((select platform.my_business_ids())::uuid[]));

-- One set as the API answers it.
create function jobs.saved_filter_json(f jobs.saved_filters) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', f.id, 'business_id', f.business_id, 'name', f.name,
                            'filters', f.filters, 'updated_at', f.updated_at)
$$;
revoke execute on function jobs.saved_filter_json(jobs.saved_filters)
  from public, anon, authenticated, service_role;

-- The caller's live sets in one business, last changed first.
-- Answers {outcome}: ok {saved_filters} | not_found (not an active member).
create function jobs.list_saved_filters(business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  -- coalesce: a null business makes the test null, and null must refuse, not skip the check.
  if not coalesce(list_saved_filters.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'ok', 'saved_filters',
    coalesce((select jsonb_agg(jobs.saved_filter_json(f) order by f.updated_at desc, f.id)
                from jobs.saved_filters f
               where f.business_id = list_saved_filters.business
                 and f.user_id = auth.uid() and f.deleted_at is null), '[]'::jsonb));
end
$$;

-- Saves the caller's set under a name. The same live name (any case) is replaced: name, filters
-- and updated_at. A new name past 20 live sets is refused.
-- Answers {outcome}: ok {saved_filter} | not_found | too_many.
create function jobs.save_filters(business uuid, name text, filters jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  saved jobs.saved_filters;
begin
  if not coalesce(save_filters.business = any (platform.my_business_ids()), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- One save at a time per person and business, so the cap holds under parallel saves.
  perform pg_advisory_xact_lock(hashtextextended('jobs.saved_filters:' || save_filters.business
                                                 || ':' || me, 0));
  update jobs.saved_filters f
     set name = save_filters.name, filters = save_filters.filters, updated_at = clock_timestamp()
   where f.business_id = save_filters.business and f.user_id = me
     and lower(f.name) = lower(save_filters.name) and f.deleted_at is null
  returning f.* into saved;
  if saved.id is null then
    -- 20 = MAX_SAVED_FILTERS in @jovi/shared.
    if (select count(*) from jobs.saved_filters f
         where f.business_id = save_filters.business and f.user_id = me
           and f.deleted_at is null) >= 20 then
      return jsonb_build_object('outcome', 'too_many');
    end if;
    insert into jobs.saved_filters (business_id, user_id, name, filters, created_at, updated_at)
    values (save_filters.business, me, save_filters.name, save_filters.filters,
            clock_timestamp(), clock_timestamp())
    returning * into saved;
  end if;
  return jsonb_build_object('outcome', 'ok', 'saved_filter', jobs.saved_filter_json(saved));
end
$$;

revoke execute on function jobs.list_saved_filters(uuid)
  from public, anon, authenticated, service_role;
revoke execute on function jobs.save_filters(uuid, text, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function jobs.list_saved_filters(uuid) to jovi_api;
grant execute on function jobs.save_filters(uuid, text, jsonb) to jovi_api;
