-- Checks the old rows for the rule of 20270105030000 (B993), in its own step so no one waits for it.
alter table messaging.notifications validate constraint notifications_job_change_known;
