-- B269: drop the old export audit door audit.record_export (B27). It checked only membership, not a
-- right; the jobs and compare exports use their own doors since B268 and no API calls it. Nothing
-- is hosted yet, so one migration revokes and drops (see the spec's shape.md).
-- Spec: agent-os/specs/2026-12-19-0828-drop-old-export-audit-door
revoke execute on function audit.record_export(uuid, integer) from jovi_api;
drop function audit.record_export(uuid, integer);
