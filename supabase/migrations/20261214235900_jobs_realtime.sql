-- B122: the owner web follows job changes through Supabase Realtime.
-- Spec: agent-os/specs/2026-12-14-2359-web-live-board
-- jobs.jobs is NOT published: Realtime would send whole rows (address, notes, customer, price)
-- past the Data API to anyone its RLS lets read them (ADR 0011). Instead one signal row per
-- business says "the board changed"; the web then asks /v1/board. No personal data in it.
-- Job writes in one business serialize on its one signal row: fine for the pilot, but keep job
-- transactions short.

create table jobs.board_changes (
  business_id uuid primary key references identity.businesses (id) on delete cascade,
  changed_at timestamptz not null default now()
);

alter table jobs.board_changes enable row level security;
revoke all on jobs.board_changes from public, anon, authenticated;
grant select on jobs.board_changes to authenticated;

-- The same people who see the whole board (jobs_read). Techs get no signal.
create policy board_changes_read on jobs.board_changes for select to authenticated
  using (business_id = any ((select platform.my_business_ids_with('job.view_all'))::uuid[]));

-- Any job write, soft delete included, bumps its business's row. Security definer: the writers
-- have no grant on this table.
create function jobs.signal_board_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into jobs.board_changes (business_id, changed_at)
  values (coalesce(new.business_id, old.business_id), now())
  on conflict (business_id) do update set changed_at = excluded.changed_at;
  return null;
end
$$;
revoke execute on function jobs.signal_board_change() from public, anon, authenticated;

create trigger signal_board_change after insert or update or delete on jobs.jobs
  for each row execute function jobs.signal_board_change();

-- Hosted Supabase owns the supabase_realtime publication (always there, empty by default): the
-- create below only matters for plain Postgres in CI (scripts/db-test.sh). Running this twice
-- changes nothing.
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'jobs' and tablename = 'board_changes'
  ) then
    alter publication supabase_realtime add table jobs.board_changes;
  end if;
end
$$;
