-- A new action: erase a team member's personal data on their request (B232, issue #228).
-- Spec: agent-os/specs/2026-12-19-2300-tech-deletion-request
-- Its own file so the shared key and the catalog land together; the erase itself comes next.

-- Only the owner erases a person: 8.6 gives techs no team rights. Split from team.manage because
-- an erase is final. New businesses get it already: create_business gives the owner every key.
insert into identity.permissions (key, description) values
  ('team.erase', 'Erase a team member''s personal data on their request');

-- Existing businesses: owners hold every action.
insert into identity.role_permissions (business_id, role_id, permission_key)
select r.business_id, r.id, 'team.erase'
  from identity.roles r
 where r.key = 'owner' and r.deleted_at is null
on conflict do nothing;
