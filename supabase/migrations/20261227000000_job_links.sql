-- B653: links that offer a job to a person with no login (ADR 0024).
-- Spec: agent-os/specs/2026-12-25-2200-job-by-link/b653.md

-- The foreign keys lock busy tables for a moment: give up rather than queue behind a long query.
set local lock_timeout = '5s';

create table dispatch.job_links (
  id uuid primary key default platform.uuid_v7(),
  business_id uuid not null references identity.businesses (id),
  job_id uuid not null,
  offer_id uuid not null references dispatch.job_offers (id),
  tech_id uuid not null references identity.users (id),
  -- What they keep of this job.
  tech_percent smallint not null,
  -- SHA-256 of the token in the link. The token itself is never saved.
  token_hash bytea not null,
  -- The browser that opened it: null until one does (B654).
  cookie_hash bytea,
  wrong_tries smallint not null default 0,
  made_by uuid not null references identity.users (id),
  -- Null once accepted: no time limit.
  ends_at timestamptz,
  ended_at timestamptz,
  end_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint job_links_job_fkey foreign key (business_id, job_id) references jobs.jobs (business_id, id),
  constraint job_links_token_hash_key unique (token_hash),
  constraint job_links_tech_percent_check check (tech_percent between 0 and 100),
  constraint job_links_token_hash_check check (length(token_hash) = 32),
  constraint job_links_cookie_hash_check check (length(cookie_hash) = 32),
  constraint job_links_wrong_tries_check check (wrong_tries between 0 and 5),
  constraint job_links_end_reason_check check (end_reason in (
    'said_no', 'ran_out', 'stopped', 'wrong_digits', 'someone_else', 'taken_back', 'given_back',
    'canceled', 'replaced')),
  constraint job_links_ended_with_reason check ((ended_at is null) = (end_reason is null))
);
-- One working link per person and job.
create unique index job_links_one_working on dispatch.job_links (offer_id) where ended_at is null;
create index job_links_business_job on dispatch.job_links (business_id, job_id);
create index job_links_offer on dispatch.job_links (offer_id);
create index job_links_tech on dispatch.job_links (tech_id);
create index job_links_made_by on dispatch.job_links (made_by);
-- For the timer.
create index job_links_waiting_end on dispatch.job_links (ends_at)
  where ends_at is not null and ended_at is null;

create trigger set_updated_at before update on dispatch.job_links
  for each row execute function platform.set_updated_at();
create trigger audit after insert or update or delete on dispatch.job_links
  for each row execute function audit.capture_change();
insert into audit.columns (table_name, column_name, personal) values
  ('dispatch.job_links', 'id', false),
  ('dispatch.job_links', 'business_id', false),
  ('dispatch.job_links', 'job_id', false),
  ('dispatch.job_links', 'offer_id', false),
  ('dispatch.job_links', 'tech_id', false),
  ('dispatch.job_links', 'tech_percent', false),
  ('dispatch.job_links', 'token_hash', true),
  ('dispatch.job_links', 'cookie_hash', true),
  ('dispatch.job_links', 'wrong_tries', false),
  ('dispatch.job_links', 'made_by', false),
  ('dispatch.job_links', 'ends_at', false),
  ('dispatch.job_links', 'ended_at', false),
  ('dispatch.job_links', 'end_reason', false),
  ('dispatch.job_links', 'created_at', false),
  ('dispatch.job_links', 'updated_at', false);

-- As identity.outside_techs: no policy and no grant to authenticated, read only through the functions.
alter table dispatch.job_links enable row level security;
grant select, insert, update, delete on dispatch.job_links to service_role;
