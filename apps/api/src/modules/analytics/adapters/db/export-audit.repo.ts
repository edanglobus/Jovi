// Postgres side of ExportAuditRepo: audit.record_jobs_export and audit.record_compare_export
// (migration 20261219130000). Spec: agent-os/specs/2026-12-19-0230-export-audit-doors
import type { Db } from "../../../../platform/db";
import type { ExportAuditRepo } from "../../application/ports";

export function createExportAuditRepo(db: Db): ExportAuditRepo {
  return {
    recordJobsExport: (userId, lines) =>
      db.asCaller(userId, async (query) => {
        for (const line of lines) {
          await query("select audit.record_jobs_export($1, $2)", [line.businessId, line.jobs]);
        }
      }),
    recordCompareExport: (userId, businessId, jobs) =>
      db.asCaller(userId, async (query) => {
        await query("select audit.record_compare_export($1, $2)", [businessId, jobs]);
      }),
  };
}
