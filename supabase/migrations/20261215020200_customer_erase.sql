-- Delete customer data on request (CCPA, product spec 8.6, B59).
-- Spec: agent-os/specs/2026-12-15-0059-customer-erase

-- A new action ----------------------------------------------------------------------------------

-- Only the owner erases a customer: 8.6 gives techs no customer rights beyond their own active
-- job. New businesses get it already: create_business gives the owner every catalog key.
insert into identity.permissions (key, description) values
  ('customer.erase', 'Erase a customer''s personal data on request (CCPA)');

-- Existing businesses: owners hold every action.
insert into identity.role_permissions (business_id, role_id, permission_key)
select r.business_id, r.id, 'customer.erase'
  from identity.roles r
 where r.key = 'owner' and r.deleted_at is null
on conflict do nothing;
