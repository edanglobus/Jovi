-- B714: only a person with a login can be a member. An outside tech has a null login_id (ADR 0024), so
-- this key refuses them for every role. 20261227140100 checks the rows of before.
-- Spec: agent-os/specs/2026-12-26-1130-outside-techs-erased

-- Changing busy tables takes a short lock: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- memberships_user_id_fkey stays: every key to a person points at identity.users (id).
alter table identity.memberships
  add constraint memberships_login_fkey foreign key (user_id) references identity.users (login_id)
  on delete restrict not valid;
