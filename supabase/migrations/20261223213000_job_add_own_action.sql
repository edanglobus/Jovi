-- A new action: a tech adds a job for a business they work for and holds it at once (B435).
-- Spec: agent-os/specs/2026-12-23-0032-tech-adds-job
-- Its own file so the shared key and the catalog land together; the tech's role and the job
-- itself come next.

-- Split from job.create, which also opens editing any job. New businesses' owners get it already:
-- create_business gives the owner every key.
insert into identity.permissions (key, description) values
  ('job.add_own', 'Add a job for the business and hold it yourself');

-- Existing businesses: owners hold every action.
insert into identity.role_permissions (business_id, role_id, permission_key)
select r.business_id, r.id, 'job.add_own'
  from identity.roles r
 where r.key = 'owner' and r.deleted_at is null
on conflict do nothing;
