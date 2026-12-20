-- B173: one row per large Excel export built on the queue. The file sits in the private
-- `exports` bucket at <business_id>/<id>.xlsx; the row says who asked and whether it is ready.
-- Spec: agent-os/specs/2026-12-20-1910-large-export-queue

create table analytics.exports (
  -- Made on the device (product spec 8), so a retry reuses it.
  id uuid primary key,
  -- restrict: export rows are only soft-deleted, so deleting their business or user stops here.
  business_id uuid not null references identity.businesses (id) on delete restrict,
  requested_by uuid not null references identity.users (id) on delete restrict,
  kind text not null check (kind in ('jobs')),
  -- The queue body without its id. Personal (search text can hold a phone or a name): cleared
  -- once the export is ready or failed.
  filters jsonb,
  jobs integer not null check (jobs >= 0),
  state text not null default 'building' check (state in ('building', 'ready', 'failed')),
  storage_path text unique,
  size_bytes integer check (size_bytes > 0),
  ready_at timestamptz,
  failed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- messaging.notifications points at an export of its own business.
  constraint exports_business_id unique (business_id, id),
  check ((state = 'ready') = (ready_at is not null and storage_path is not null
                              and size_bytes is not null)),
  check ((state = 'failed') = (failed_at is not null))
);
-- Building exports of one person in one business (the EXPORT_MAX_BUILDING check).
create index exports_requester_state on analytics.exports (business_id, requested_by, state);
-- Foreign key to identity.users: deleting or merging a user scans by it.
create index exports_requested_by on analytics.exports (requested_by);

create trigger set_updated_at before update on analytics.exports
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on analytics.exports
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('analytics.exports', 'id', false),
  ('analytics.exports', 'business_id', false),
  ('analytics.exports', 'requested_by', false),
  ('analytics.exports', 'kind', false),
  ('analytics.exports', 'filters', true),
  ('analytics.exports', 'jobs', false),
  ('analytics.exports', 'state', false),
  ('analytics.exports', 'storage_path', false),
  ('analytics.exports', 'size_bytes', false),
  ('analytics.exports', 'ready_at', false),
  ('analytics.exports', 'failed_at', false),
  ('analytics.exports', 'created_at', false),
  ('analytics.exports', 'updated_at', false),
  ('analytics.exports', 'deleted_at', false);

-- No one reads it directly: RLS on, no policy, no grant. Only the definer functions of
-- 20261220191100 touch it.
alter table analytics.exports enable row level security;
revoke all on analytics.exports from public, anon, authenticated, service_role, jovi_api;
