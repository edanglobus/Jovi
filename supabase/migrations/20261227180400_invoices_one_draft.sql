-- Backstop (B591): a job has at most one draft invoice that is not deleted. The constraint
-- invoices_job_version, dropped in 20261227180100, held part of that.
-- It can't fail on rows the functions wrote, each under the job's lock: documents.create_invoice refuses
-- a job with a draft, and documents.revise_invoice starts only from the newest version, never a draft.
-- Spec: agent-os/specs/2026-12-26-1400-cancel-invoice

-- The build stops writes to the table: give up rather than queue behind a long query.
set local lock_timeout = '5s';

-- Rows first: say how many jobs are wrong and change nothing. A person decides which draft stays.
do $$
declare
  jobs_with_more integer;
begin
  select count(*) into jobs_with_more
    from (select 1 from documents.invoices i
           where i.status = 'draft' and i.deleted_at is null
           group by i.business_id, i.job_id having count(*) > 1) j;
  if jobs_with_more > 0 then
    raise exception '% jobs have more than one draft invoice: delete the extra ones first', jobs_with_more
      using errcode = 'unique_violation';
  end if;
end
$$;

create unique index if not exists invoices_one_draft on documents.invoices (business_id, job_id)
  where status = 'draft' and deleted_at is null;
