// Module: analytics. Monthly totals, insights, months archive, exports. Listens only, publishes nothing.
// This file is the only public door into the module. Other modules import from here only.
import type { AuditLog } from "../../platform/audit";
import type { Db } from "../../platform/db";
import { createHistoryMonthsRepo, createSettlementExportRepo } from "./adapters/db/archive.repo";
import { createMonthBreakdownsRepo } from "./adapters/db/breakdowns.repo";
import { createMonthlyGoalRepo, createMonthNumbersRepo } from "./adapters/db/month.repo";
import { createTimeZoneRepo } from "./adapters/db/time-zone.repo";
import { mountArchiveRoutes } from "./adapters/http/archive.routes";
import { mountExportRoutes } from "./adapters/http/export.routes";
import { mountInsightsRoutes } from "./adapters/http/insights.routes";
import { exportJobs } from "./application/export-jobs";
import { exportSettlement } from "./application/export-settlement";
import { getMonthBreakdowns } from "./application/get-month-breakdowns";
import { getMonthInsights } from "./application/get-month-insights";
import { listHistoryMonths } from "./application/list-history-months";
import type { JobListPort, SheetPort } from "./application/ports";
import { setMonthlyGoal } from "./application/set-monthly-goal";

export { mountArchiveRoutes, mountExportRoutes, mountInsightsRoutes };

export function createAnalyticsModule(deps: {
  db: Db;
  /** The jobs module's searchJobs: the export reads the list only through its door. */
  searchJobs: JobListPort;
  spreadsheet: SheetPort;
  audit: AuditLog;
}) {
  return {
    getMonthInsights: getMonthInsights({ months: createMonthNumbersRepo(deps.db) }),
    getMonthBreakdowns: getMonthBreakdowns({ breakdowns: createMonthBreakdownsRepo(deps.db) }),
    setMonthlyGoal: setMonthlyGoal({ goals: createMonthlyGoalRepo(deps.db) }),
    exportJobs: exportJobs({
      searchJobs: deps.searchJobs,
      timeZones: createTimeZoneRepo(deps.db),
      sheets: deps.spreadsheet,
      audit: deps.audit,
    }),
    listHistoryMonths: listHistoryMonths({ months: createHistoryMonthsRepo(deps.db) }),
    exportSettlement: exportSettlement({
      settlements: createSettlementExportRepo(deps.db),
      sheets: deps.spreadsheet,
      audit: deps.audit,
    }),
  };
}
