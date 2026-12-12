-- Identity: businesses, users, memberships, roles and permissions (product-spec 8.4, 8.6).
-- Spec: agent-os/specs/2026-12-12-1540-db-baseline
-- Ids: the app makes UUIDv7 ids on the device (8.4); the default is only a fallback.
create schema identity;
grant usage on schema identity to authenticated, service_role;
alter default privileges in schema identity revoke execute on functions from public;

create table identity.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  phone text check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  time_zone text not null,
  review_link text,
  default_tech_percent smallint check (default_tech_percent between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- One person. Not tied to a business, so no business_id. Same id as the Supabase auth user.
create table identity.users (
  id uuid primary key references auth.users (id) on delete restrict,
  phone text not null check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Global catalog of actions from the 8.6 matrix. Roles per business pick from it.
create table identity.permissions (
  key text primary key check (key ~ '^[a-z_]+\.[a-z_]+$'),
  description text not null
);

create table identity.roles (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  key text not null check (key ~ '^[a-z_]+$'),
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- Lets other tables check that a role belongs to the same business.
  unique (business_id, id)
);
create unique index roles_business_key on identity.roles (business_id, key) where deleted_at is null;

create table identity.role_permissions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  role_id uuid not null,
  permission_key text not null references identity.permissions (key),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (business_id, role_id) references identity.roles (business_id, id)
);
create unique index role_permissions_role_key on identity.role_permissions (business_id, role_id, permission_key)
  where deleted_at is null;

create table identity.memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references identity.businesses (id),
  user_id uuid not null references identity.users (id),
  role_id uuid not null,
  tech_percent smallint check (tech_percent between 0 and 100),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (business_id, role_id) references identity.roles (business_id, id)
);
-- One membership per user per business; a tech can still serve many businesses.
create unique index memberships_business_user on identity.memberships (business_id, user_id)
  where deleted_at is null;
-- Not led by business_id on purpose: the users policy and "my businesses" look up by user.
create index memberships_user on identity.memberships (user_id);

create trigger set_updated_at before update on identity.businesses
  for each row execute function platform.set_updated_at();
create trigger set_updated_at before update on identity.users
  for each row execute function platform.set_updated_at();
create trigger set_updated_at before update on identity.roles
  for each row execute function platform.set_updated_at();
create trigger set_updated_at before update on identity.role_permissions
  for each row execute function platform.set_updated_at();
create trigger set_updated_at before update on identity.memberships
  for each row execute function platform.set_updated_at();

insert into identity.permissions (key, description) values
  ('job.create', 'Create jobs'),
  ('job.assign', 'Assign jobs to techs'),
  ('job.view_all', 'See every job of the business, not only own'),
  ('job.accept', 'Accept a job offer'),
  ('job.update_status', 'Move a job through its statuses'),
  ('job.close', 'Close a job'),
  ('job.change_amount_after_close', 'Change the amount after a job is closed'),
  ('job.cancel', 'Cancel a job'),
  ('customer.view', 'See customer details beyond own active job'),
  ('balance.view_all', 'See every tech''s balance and settlements'),
  ('settlement.manage', 'Close a week and record settlements'),
  ('analytics.view_all', 'See analytics for the whole business'),
  ('export.run', 'Export to Excel'),
  ('import.run', 'Import from Excel'),
  ('team.manage', 'Manage techs and split percents'),
  ('business.manage', 'Change business settings and permissions');

-- RLS: the last net (8.6). The app only reads; writes come from the API in later items.
-- Soft-deleted rows are hidden from the app; restore (30 days) is an API action.
alter table identity.businesses enable row level security;
alter table identity.users enable row level security;
alter table identity.permissions enable row level security;
alter table identity.roles enable row level security;
alter table identity.role_permissions enable row level security;
alter table identity.memberships enable row level security;

grant select on all tables in schema identity to authenticated;
grant select, insert, update, delete on all tables in schema identity to service_role;

create policy businesses_read on identity.businesses for select to authenticated
  using (id = (select platform.current_business_id()) and deleted_at is null);

create policy permissions_read on identity.permissions for select to authenticated
  using (true);

create policy roles_read on identity.roles for select to authenticated
  using (business_id = (select platform.current_business_id()) and deleted_at is null);

create policy role_permissions_read on identity.role_permissions for select to authenticated
  using (business_id = (select platform.current_business_id()) and deleted_at is null);

-- A tech sees only their own membership; only the owner manages split percents (8.6).
create policy memberships_read on identity.memberships for select to authenticated
  using (
    business_id = (select platform.current_business_id())
    and deleted_at is null
    and (user_id = (select platform.current_user_id()) or (select platform.has_permission('team.manage')))
  );

-- An owner still sees disabled techs (history stays), but not removed ones.
create policy users_read on identity.users for select to authenticated
  using (
    deleted_at is null
    and (
      id = (select platform.current_user_id())
      or (
        (select platform.has_permission('team.manage'))
        and exists (
          select 1 from identity.memberships m
          where m.user_id = users.id
            and m.business_id = (select platform.current_business_id())
            and m.deleted_at is null
        )
      )
    )
  );
