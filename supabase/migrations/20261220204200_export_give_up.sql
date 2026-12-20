-- B173, review of PR #510: an export whose queue item parked (5 tries), was dropped (the
-- requester lost export.run) or never ran stays `building` with its filters (personal) on the
-- row, since only finish_export and fail_export clear them. The API already shows it failed past
-- EXPORT_GIVE_UP_MINUTES (LE27); this sweep makes the row say so and clears the filters.
-- Spec: agent-os/specs/2026-12-20-1910-large-export-queue

-- The sweep's rows only; the table is new in this PR, so no concurrent build is needed.
create index exports_building on analytics.exports (created_at)
  where state = 'building' and deleted_at is null;

-- Fails every building export older than 60 minutes (EXPORT_GIVE_UP_MINUTES in @jovi/shared),
-- in every business, filters cleared, no notice. Answers the count. Not definer, no grant: only
-- pg_cron runs it, as the owner. A late finish_export on such a row already answers failed.
create function analytics.give_up_exports() returns integer
language plpgsql set search_path = '' as $$
declare
  given_up integer;
begin
  update analytics.exports e
     set state = 'failed', failed_at = now(), filters = null
   where e.state = 'building' and e.deleted_at is null
     and e.created_at <= now() - interval '60 minutes';
  get diagnostics given_up = row_count;
  return given_up;
end
$$;
revoke execute on function analytics.give_up_exports()
  from public, anon, authenticated, service_role, jovi_api;

-- Every 10 minutes from minute 7 (away from 17, 41, 47 and the */10 and 5-55/10 jobs), so filters
-- stay at most about 70 minutes. cron.schedule replaces a job of the same name.
select cron.schedule('give-up-exports', '7-57/10 * * * *', 'select analytics.give_up_exports()');
