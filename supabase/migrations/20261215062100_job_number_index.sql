-- B155: a job number is unique per business; the counter reads max(number) through it.
create unique index if not exists jobs_business_number on jobs.jobs (business_id, number);
