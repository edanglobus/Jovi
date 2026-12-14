-- B122: the owner web follows jobs.jobs through Supabase Realtime.
-- Spec: agent-os/specs/2026-12-14-2359-web-live-board
-- Realtime checks each change against the jobs.jobs RLS policies as the subscriber, so no
-- grant, policy or replica identity change. Supabase always has the publication; plain
-- Postgres (scripts/db-test.sh) may not. Running this twice changes nothing.
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'jobs' and tablename = 'jobs'
  ) then
    alter publication supabase_realtime add table jobs.jobs;
  end if;
end
$$;
