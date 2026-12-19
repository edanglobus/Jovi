-- Append-only audit log: who, what, when, before and after (product-spec 8.4, 8.6, 10).
-- Personal values are never kept, only that they changed (ADR 0011).
-- Spec: agent-os/specs/2026-12-12-2315-audit-log
create schema audit;

-- No foreign keys on purpose: the log outlives the rows it describes, and logging must never
-- block a business write.
create table audit.log (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  -- Null when no one is signed in, e.g. a scheduled job.
  actor_user_id uuid,
  -- Lower case dotted words: `identity.memberships.update`, `export.run`.
  action text not null check (action ~ '^[a-z0-9_]+(\.[a-z0-9_]+)+$'),
  table_name text not null,
  row_id uuid not null,
  -- On update the columns whose value changed; on insert and delete every column.
  changed_columns text[],
  before jsonb,
  after jsonb,
  -- A device name such as "iPhone 15", never an IP address, device id or push token.
  device text,
  occurred_at timestamptz not null default now()
);
create index log_business_time on audit.log (business_id, occurred_at desc);
create index log_business_row on audit.log (business_id, row_id);

-- No one reads it yet; who sees the Activity screen is decided with that screen.
alter table audit.log enable row level security;
revoke all on audit.log from public, anon, authenticated, service_role;

-- Append-only for every role and for a grant given by mistake. Only a migration (CI) could
-- disable or drop these triggers.
create function audit.refuse_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'audit.log is append-only: % is not allowed', tg_op;
end
$$;
create trigger refuse_update_delete before update or delete on audit.log
  for each row execute function audit.refuse_change();
create trigger refuse_truncate before truncate on audit.log
  for each statement execute function audit.refuse_change();

-- Every column of every audited table, sorted into personal or not (ADR 0011). Personal and
-- unlisted columns are logged as "changed". A test fails when an audited column is missing here.
create table audit.columns (
  table_name text not null,
  column_name text not null,
  personal boolean not null,
  primary key (table_name, column_name)
);
alter table audit.columns enable row level security;
revoke all on audit.columns from public, anon, authenticated, service_role;

insert into audit.columns (table_name, column_name, personal) values
  ('identity.businesses', 'id', false),
  ('identity.businesses', 'name', true),
  ('identity.businesses', 'phone', true),
  ('identity.businesses', 'time_zone', false),
  ('identity.businesses', 'review_link', false),
  ('identity.businesses', 'default_tech_percent', false),
  ('identity.businesses', 'created_at', false),
  ('identity.businesses', 'updated_at', false),
  ('identity.businesses', 'deleted_at', false),
  -- No trigger (no business_id); the API logs changes with record().
  ('identity.users', 'id', false),
  ('identity.users', 'phone', true),
  ('identity.users', 'name', true),
  ('identity.users', 'created_at', false),
  ('identity.users', 'updated_at', false),
  ('identity.users', 'deleted_at', false),
  ('identity.roles', 'id', false),
  ('identity.roles', 'business_id', false),
  ('identity.roles', 'key', false),
  ('identity.roles', 'name', false),
  ('identity.roles', 'created_at', false),
  ('identity.roles', 'updated_at', false),
  ('identity.roles', 'deleted_at', false),
  ('identity.role_permissions', 'id', false),
  ('identity.role_permissions', 'business_id', false),
  ('identity.role_permissions', 'role_id', false),
  ('identity.role_permissions', 'permission_key', false),
  ('identity.role_permissions', 'created_at', false),
  ('identity.role_permissions', 'updated_at', false),
  ('identity.role_permissions', 'deleted_at', false),
  ('identity.memberships', 'id', false),
  ('identity.memberships', 'business_id', false),
  ('identity.memberships', 'user_id', false),
  ('identity.memberships', 'role_id', false),
  ('identity.memberships', 'tech_percent', false),
  ('identity.memberships', 'active', false),
  ('identity.memberships', 'created_at', false),
  ('identity.memberships', 'updated_at', false),
  ('identity.memberships', 'deleted_at', false);

-- Keeps the values of columns listed as not personal; every other key becomes "changed".
create function audit.mask(table_name text, data jsonb) returns jsonb
-- Strict: no row in, no row out (before on insert, after on delete).
language sql stable strict set search_path = '' as $$
  select coalesce(jsonb_object_agg(d.key, case when c.personal is false then d.value
                                               else to_jsonb('changed'::text) end), '{}'::jsonb)
    from jsonb_each(data) d
    left join audit.columns c on c.table_name = mask.table_name and c.column_name = d.key
$$;

-- Writes one row per change on a business table. Attach it to every business table:
--   create trigger audit after insert or update or delete on <schema>.<table>
--     for each row execute function audit.capture_change();
create function audit.capture_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  changed jsonb := to_jsonb(coalesce(new, old));
  audited text := format('%s.%s', tg_table_schema, tg_table_name);
  old_row jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  new_row jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  columns text[];
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(n.key order by n.key), '{}') into columns
      from jsonb_each(new_row) n
     where n.value is distinct from old_row -> n.key;
    -- Only the changed columns, so an unchanged personal column is not marked "changed".
    old_row := (select coalesce(jsonb_object_agg(o.key, o.value), '{}'::jsonb)
                  from jsonb_each(old_row) o where o.key = any(columns));
    new_row := (select coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb)
                  from jsonb_each(new_row) n where n.key = any(columns));
    -- Nothing changed, nothing to log.
    if columns = '{}' then
      return null;
    end if;
  else
    select array_agg(k order by k) into columns from jsonb_object_keys(changed) k;
  end if;

  insert into audit.log (business_id, actor_user_id, action, table_name, row_id, changed_columns,
                         before, after)
  values (
    -- A business row is its own business. Any other table must have business_id, or this fails.
    case when (tg_table_schema, tg_table_name) = ('identity', 'businesses')
      then (changed ->> 'id')::uuid else (changed ->> 'business_id')::uuid end,
    platform.current_user_id(),
    format('%s.%s.%s', tg_table_schema, tg_table_name, lower(tg_op)),
    audited,
    (changed ->> 'id')::uuid,
    columns,
    audit.mask(audited, old_row),
    audit.mask(audited, new_row)
  );
  return null;
end
$$;

-- For actions that change no row (export, import, new device login). Only the API's role calls
-- it, and it names the actor because its DB session may carry no token. Before and after are
-- masked by table_name like trigger rows, so table_name must be the table the keys come from.
-- Keys that are not columns of a listed table (e.g. an export's row count) are kept as "changed".
create function audit.record(
  business_id uuid,
  actor_user_id uuid,
  action text,
  table_name text,
  row_id uuid,
  before jsonb,
  after jsonb,
  device text
) returns uuid
language sql security definer set search_path = '' as $$
  insert into audit.log (business_id, actor_user_id, action, table_name, row_id, changed_columns,
                         before, after, device)
  values (business_id, actor_user_id, action, table_name, row_id,
          (select coalesce(array_agg(distinct k order by k), '{}') from (
             select jsonb_object_keys(coalesce(before, '{}'))
             union all select jsonb_object_keys(coalesce(after, '{}'))) keys(k)),
          audit.mask(table_name, before), audit.mask(table_name, after), device)
  returning id
$$;

revoke execute on all functions in schema audit from public;
alter default privileges in schema audit revoke execute on functions from public;
grant usage on schema audit to service_role;
revoke execute on function audit.record(uuid, uuid, text, text, uuid, jsonb, jsonb, text)
  from anon, authenticated;
grant execute on function audit.record(uuid, uuid, text, text, uuid, jsonb, jsonb, text)
  to service_role;

create trigger audit after insert or update or delete on identity.businesses
  for each row execute function audit.capture_change();
create trigger audit after insert or update or delete on identity.memberships
  for each row execute function audit.capture_change();
create trigger audit after insert or update or delete on identity.roles
  for each row execute function audit.capture_change();
create trigger audit after insert or update or delete on identity.role_permissions
  for each row execute function audit.capture_change();
