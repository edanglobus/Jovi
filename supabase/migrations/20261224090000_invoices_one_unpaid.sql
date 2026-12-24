-- B564: finds a business's unpaid invoices without reading the paid ones, and holds that a job has at
-- most one. Spec: agent-os/specs/2026-12-24-0141-unpaid-in-job-lists
-- It can't fail on saved rows. Only documents.* functions write invoices, each under the job's lock:
-- a new version starts only from the newest one, which is not a draft and not paid; its send first
-- makes the version before it `replaced`; a send is refused while a version is paid, so an undone
-- paid mark never stands beside a newer sent one.
create unique index if not exists invoices_one_unpaid on documents.invoices (business_id, job_id)
  where status = 'sent' and deleted_at is null;
