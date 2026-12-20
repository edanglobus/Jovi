-- B294: one row per business and day once its evening summary went (or was decided), so a
-- retried queue item never sends twice. Ids and a date only (no personal data, no numbers).
-- Spec: agent-os/specs/2026-12-20-1800-evening-summary

create table messaging.evening_summaries (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id) on delete restrict,
  day date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- One per business and day; leads with business_id like every index, and serves the foreign key.
  constraint evening_summaries_one unique (business_id, day)
);

create trigger set_updated_at before update on messaging.evening_summaries
  for each row execute function platform.set_updated_at();

create trigger audit after insert or update or delete on messaging.evening_summaries
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('messaging.evening_summaries', 'id', false),
  ('messaging.evening_summaries', 'business_id', false),
  ('messaging.evening_summaries', 'day', false),
  ('messaging.evening_summaries', 'created_at', false),
  ('messaging.evening_summaries', 'updated_at', false),
  ('messaging.evening_summaries', 'deleted_at', false);

-- No one reads it through the API: RLS on, no policy, no grant. Only definers touch it.
alter table messaging.evening_summaries enable row level security;
revoke all on messaging.evening_summaries from public, anon, authenticated, service_role, jovi_api;
