-- B652: a person may have no login (an outside tech, ADR 0024). Only the shape of identity.users;
-- 20261226220100 checks the keys, drops the old one and adds the outside techs.
-- Spec: agent-os/specs/2026-12-25-2200-job-by-link/b652.md

-- Changing busy tables takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- login_id is the id of a person who logs in, else null, so only they need a row in auth.users.
alter table identity.users
  add column has_login boolean not null default true,
  add column login_id uuid generated always as (case when has_login then id end) stored,
  add constraint users_login_id_key unique (login_id);
insert into audit.columns (table_name, column_name, personal) values
  ('identity.users', 'has_login', false),
  ('identity.users', 'login_id', false);

alter table identity.users
  add constraint users_login_id_fkey foreign key (login_id) references auth.users (id)
    on delete restrict not valid,
  -- Their name and phone are saved once, in identity.outside_techs.
  add constraint users_no_login_empty
    check (has_login or num_nonnulls(name, phone, username) = 0) not valid;
