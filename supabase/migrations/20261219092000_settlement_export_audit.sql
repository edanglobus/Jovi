-- B265: the settlement export's own audit door, called by the API before the file is built.
-- audit.record_export (B27) stays the jobs export's door. Like audit.record_tech_pay_export the
-- actor is the caller and only the count is kept (ADR 0011), on the table it exports with the
-- settlement as the row. The right is checked live: export.run, or for the caller's own
-- settlement balance.view_own (8.6: tech exports own only). Else 42501 (API: 403).
-- Spec: agent-os/specs/2026-12-19-0026-export-audit-door
create function audit.record_settlement_export(business uuid, settlement uuid, jobs integer)
returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  owner_tech uuid;
begin
  select s.tech_id into owner_tech
    from ledger.settlements s
   where s.business_id = record_settlement_export.business
     and s.id = record_settlement_export.settlement;
  if auth.uid() is null
     or owner_tech is null
     or not coalesce(record_settlement_export.business = any (platform.my_business_ids()), false)
     or not (platform.can(record_settlement_export.business, 'export.run')
             or (owner_tech = auth.uid()
                 and platform.can(record_settlement_export.business, 'balance.view_own'))) then
    raise exception 'only someone who may export this settlement records its export'
      using errcode = 'insufficient_privilege';
  end if;
  if record_settlement_export.jobs is null or record_settlement_export.jobs < 0 then
    raise exception 'jobs must be a count' using errcode = 'invalid_parameter_value';
  end if;
  return audit.record(record_settlement_export.business, auth.uid(), 'export.run',
    'ledger.settlements', record_settlement_export.settlement, null,
    jsonb_build_object('jobs', record_settlement_export.jobs), null);
end
$$;

revoke execute on function audit.record_settlement_export(uuid, uuid, integer)
  from public, anon, authenticated, service_role;
grant execute on function audit.record_settlement_export(uuid, uuid, integer) to jovi_api;
