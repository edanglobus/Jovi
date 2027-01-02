-- B1002: one live name per person, business and page. Spec: agent-os/specs/2027-01-02-0010-customer-filters
alter table jobs.saved_filters validate constraint saved_filters_page_known;
create unique index if not exists saved_filters_one_name_per_page
  on jobs.saved_filters (business_id, user_id, page, lower(name)) where deleted_at is null;
-- It would refuse one name on both pages.
drop index if exists jobs.saved_filters_one_name;
