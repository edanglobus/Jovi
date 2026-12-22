-- B358: split_saved also filters by table_name (the two tables its case names, same rows), so
-- it reads through log_business_table. create or replace keeps the grants (none).
create or replace function identity.get_started_signals(business uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'invite_tech',
      exists (select 1 from identity.invites i where i.business_id = get_started_signals.business)
      or exists (select 1 from identity.memberships m
                   join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
                  where m.business_id = get_started_signals.business and r.key = 'technician'),
    'split_saved',
      exists (select 1 from audit.log l
                join identity.businesses b on b.id = l.business_id
               where l.business_id = get_started_signals.business
                 and l.occurred_at > b.created_at
                 and l.table_name in ('identity.businesses', 'identity.memberships')
                 and l.action in ('identity.businesses.update', 'identity.memberships.update')
                 and case l.table_name
                       when 'identity.businesses' then 'default_tech_percent' = any (l.changed_columns)
                       else 'tech_percent' = any (l.changed_columns)
                            and not 'active' = any (l.changed_columns)
                     end))
$$;
