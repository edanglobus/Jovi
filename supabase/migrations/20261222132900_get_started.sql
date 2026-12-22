-- B329: the owner's get started card, hidden per business. No row means not hidden; the steps
-- are never stored (20261222132910 reads them from data).
-- Spec: agent-os/specs/2026-12-22-1329-get-started

create table analytics.get_started (
  id uuid primary key default platform.uuid_v7(),
  -- restrict: rows are only soft-deleted, so deleting their business or user stops here.
  business_id uuid not null unique references identity.businesses (id) on delete restrict,
  hidden_at timestamptz,
  hidden_by uuid references identity.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check ((hidden_at is null) = (hidden_by is null))
);
-- Foreign key to identity.users: deleting or merging a user scans by it.
create index get_started_hidden_by on analytics.get_started (hidden_by);

create trigger set_updated_at before update on analytics.get_started
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on analytics.get_started
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('analytics.get_started', 'id', false),
  ('analytics.get_started', 'business_id', false),
  ('analytics.get_started', 'hidden_at', false),
  ('analytics.get_started', 'hidden_by', false),
  ('analytics.get_started', 'created_at', false),
  ('analytics.get_started', 'updated_at', false),
  ('analytics.get_started', 'deleted_at', false);

-- No one reads it directly: RLS on, no policy, no grant. Only the definer functions of
-- 20261222132910 touch it.
alter table analytics.get_started enable row level security;
revoke all on analytics.get_started from public, anon, authenticated, service_role, jovi_api;
