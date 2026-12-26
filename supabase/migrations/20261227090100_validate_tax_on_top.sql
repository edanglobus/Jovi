-- Validates the checks of 20261227090000 in its own transaction, so it takes no long lock (B718).
alter table jobs.jobs validate constraint jobs_tax_basis_points_check;
alter table jobs.jobs validate constraint jobs_tax_cents_check;
alter table jobs.jobs validate constraint jobs_tech_shares_tax_check;
