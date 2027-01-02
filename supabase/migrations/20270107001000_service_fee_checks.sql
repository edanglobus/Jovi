-- B1008: see 20270107000000_service_fee.sql.
alter table jobs.jobs validate constraint jobs_service_fee;
alter table jobs.job_parts validate constraint job_parts_customer_cents;
