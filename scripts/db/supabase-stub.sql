-- What a Supabase database already has, for tests on a plain Postgres (scripts/db-test.sh).
-- Copies Supabase's own definitions. Never apply this to a real database.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
  -- The role Supabase Auth runs auth hooks as.
  if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    create role supabase_auth_admin nologin noinherit;
  end if;
end
$$;

create schema if not exists extensions;
-- pgTAP is for the database tests; restore.sh sets jovi.skip_pgtap (a plain postgres has none).
do $$
begin
  if coalesce(current_setting('jovi.skip_pgtap', true), '') <> 'on' then
    create extension if not exists pgtap with schema extensions;
  end if;
end
$$;
grant usage on schema extensions to anon, authenticated, service_role, supabase_auth_admin;

create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;

create table if not exists auth.users (
  id uuid primary key,
  phone text,
  phone_confirmed_at timestamptz,
  created_at timestamptz default now()
);

-- GoTrue's login email and password hash columns (B37: a trigger refuses any password there).
alter table auth.users add column if not exists email varchar(255);
alter table auth.users add column if not exists encrypted_password varchar(255);
-- Auth refuses a log in and a refresh until then (B680).
alter table auth.users add column if not exists banned_until timestamptz;

-- Supabase Auth keeps one identity per login method; phone sign-ups get provider 'phone'.
create table if not exists auth.identities (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  identity_data jsonb not null,
  provider text not null,
  unique (provider_id, provider)
);

-- Supabase Auth's sign-in sessions; a refresh token belongs to one (older ones may have none).
create table if not exists auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz default now(),
  -- GoTrue refuses a refresh after this (B118 sets it for remembered web sessions).
  not_after timestamptz
);
-- A database stubbed before B118 has the table without it.
alter table auth.sessions add column if not exists not_after timestamptz;

-- Auth's own types for the 2-step code (B680).
do $$
begin
  if to_regtype('auth.aal_level') is null then
    create type auth.aal_level as enum ('aal1', 'aal2', 'aal3');
  end if;
  if to_regtype('auth.factor_type') is null then
    create type auth.factor_type as enum ('totp', 'webauthn', 'phone');
  end if;
  if to_regtype('auth.factor_status') is null then
    create type auth.factor_status as enum ('unverified', 'verified');
  end if;
end
$$;
alter table auth.sessions add column if not exists aal auth.aal_level;
-- The device of the session's last code.
alter table auth.sessions add column if not exists factor_id uuid;

-- The devices a person set up for the 2-step code.
create table if not exists auth.mfa_factors (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  friendly_name text,
  factor_type auth.factor_type not null,
  status auth.factor_status not null,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

-- How a session was proven, one row per method. A new code moves updated_at.
create table if not exists auth.mfa_amr_claims (
  id uuid primary key,
  session_id uuid not null references auth.sessions (id) on delete cascade,
  authentication_method text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  unique (session_id, authentication_method)
);

create table if not exists auth.refresh_tokens (
  id bigserial primary key,
  token varchar(255) unique,
  user_id varchar(255),
  revoked boolean default false,
  session_id uuid references auth.sessions (id) on delete cascade,
  created_at timestamptz default now()
);

create or replace function auth.uid() returns uuid
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

create or replace function auth.jwt() returns jsonb
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb
$$;

-- pg_cron needs shared_preload_libraries and one fixed database, so plain Postgres can't load it.
-- A small copy of its job table, cron.schedule (replaces a job of the same name) and cron.unschedule.
create schema if not exists cron;

create table if not exists cron.job (
  jobid bigserial primary key,
  schedule text not null,
  command text not null,
  jobname text unique,
  active boolean not null default true,
  username text not null default current_user
);

create or replace function cron.schedule(job_name text, schedule text, command text) returns bigint
language sql as $$
  insert into cron.job (jobname, schedule, command)
  values (job_name, schedule, command)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command
  returning jobid
$$;

-- pg_cron's unschedule by name (B201). The real one fails when no job has the name.
create or replace function cron.unschedule(job_name text) returns boolean
language sql as $$
  delete from cron.job where jobname = job_name returning true
$$;

-- Supabase Storage (B170): the bucket and object tables, only the columns our migrations and
-- tests use. Supabase turns RLS on for storage.objects and lets the API roles reach it; policies
-- decide the rest.
create schema if not exists storage;
grant usage on schema storage to anon, authenticated, service_role;

create table if not exists storage.buckets (
  id text primary key,
  name text not null unique,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  owner uuid,
  metadata jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (bucket_id, name)
);
alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
grant all on storage.buckets, storage.objects to anon, authenticated, service_role;
