// Module: analytics. Monthly totals, insights, months archive, exports, get started checklist.
// Listens only, publishes nothing. Runs the analytics.export_jobs queue item (large exports, B173).
// This file is the only public door into the module. Other modules import from here only.
import type { FileStorage, StorageWriter } from "../../integrations/storage";
import type { Db } from "../../platform/db";
import type { Logger } from "../../platform/logger";
import { type QueueHandlerEntry, queueHandler } from "../../platform/queue";
import { createHistoryMonthsRepo, createSettlementExportRepo } from "./adapters/db/archive.repo";
import { createMonthByAreaRepo } from "./adapters/db/areas.repo";
import { createMonthBreakdownsRepo } from "./adapters/db/breakdowns.repo";
import { createExportAuditRepo } from "./adapters/db/export-audit.repo";
import { createGetStartedRepo } from "./adapters/db/get-started.repo";
import { createMoneyToActOnRepo } from "./adapters/db/money-to-act-on.repo";
import { createMonthNumbersRepo } from "./adapters/db/month.repo";
import { createOwnPayRepo } from "./adapters/db/own-pay.repo";
import { createOwnerInsightsRepo } from "./adapters/db/owner-insights.repo";
import { createReturningCustomersRepo } from "./adapters/db/returning-customers.repo";
import { createSavedExportsRepo } from "./adapters/db/saved-exports.repo";
import { createSettleUpsRepo } from "./adapters/db/settle-ups.repo";
import { createTechPayRepo } from "./adapters/db/tech-pay.repo";
import { createTimeZoneRepo } from "./adapters/db/time-zone.repo";
import { mountArchiveRoutes } from "./adapters/http/archive.routes";
import { mountExportRoutes } from "./adapters/http/export.routes";
import { mountExportCompareRoutes } from "./adapters/http/export-compare.routes";
import { mountExportQueueRoutes } from "./adapters/http/export-queue.routes";
import { mountGetStartedRoutes } from "./adapters/http/get-started.routes";
import { mountInsightsRoutes } from "./adapters/http/insights.routes";
import { mountMoneyToActOnRoutes } from "./adapters/http/money-to-act-on.routes";
import { mountOwnPayRoutes } from "./adapters/http/own-pay.routes";
import { mountOwnerInsightsRoutes } from "./adapters/http/owner-insights.routes";
import { mountReturningCustomersRoutes } from "./adapters/http/returning-customers.routes";
import { mountSettleUpRoutes } from "./adapters/http/settle-ups.routes";
import { mountTechPayRoutes } from "./adapters/http/tech-pay.routes";
import { createExportFileWriter, createExportLinkSigner } from "./adapters/storage/export-files";
import { buildJobsExport } from "./application/build-jobs-export";
import { exportCompare } from "./application/export-compare";
import { exportJobs } from "./application/export-jobs";
import { exportSettlement } from "./application/export-settlement";
import { exportTechPay } from "./application/export-tech-pay";
import { getExport } from "./application/get-export";
import { getMoneyToActOn } from "./application/get-money-to-act-on";
import { getMonthBreakdowns } from "./application/get-month-breakdowns";
import { getMonthByArea } from "./application/get-month-by-area";
import { getMonthInsights } from "./application/get-month-insights";
import { getOwnMonth } from "./application/get-own-month";
import { getOwnWeek } from "./application/get-own-week";
import { getOwnerInsights } from "./application/get-owner-insights";
import { getReturningCustomers } from "./application/get-returning-customers";
import { getSettleUp } from "./application/get-settle-up";
import { confirmGetStartedSetup, getGetStarted, hideGetStarted } from "./application/get-started";
import { getTechPay } from "./application/get-tech-pay";
import { listCallAgain } from "./application/list-call-again";
import { listHistoryMonths } from "./application/list-history-months";
import { listSettleUps } from "./application/list-settle-ups";
import type { BusinessNamesPort, JobListPort, SheetPort } from "./application/ports";
import { queueJobsExport } from "./application/queue-jobs-export";
import { exportJobsKind } from "./application/queue-kinds";

export {
  mountArchiveRoutes,
  mountExportCompareRoutes,
  mountExportQueueRoutes,
  mountExportRoutes,
  mountGetStartedRoutes,
  mountInsightsRoutes,
  mountMoneyToActOnRoutes,
  mountOwnerInsightsRoutes,
  mountOwnPayRoutes,
  mountReturningCustomersRoutes,
  mountSettleUpRoutes,
  mountTechPayRoutes,
};

export function createAnalyticsModule(deps: {
  db: Db;
  /** The jobs module's searchJobs: the export reads the list only through its door. */
  searchJobs: JobListPort;
  /** The identity module's: a file says the business's name, not its id. */
  businessNames: BusinessNamesPort;
  spreadsheet: SheetPort;
  /** Signs read links with the caller's token (request path). */
  storage: FileStorage;
}) {
  const techPay = createTechPayRepo(deps.db);
  const months = createMonthNumbersRepo(deps.db);
  const settleUps = createSettleUpsRepo(deps.db);
  const exportAudit = createExportAuditRepo(deps.db);
  const exports = createSavedExportsRepo(deps.db);
  const getStarted = createGetStartedRepo(deps.db);
  const returningSums = createReturningCustomersRepo(deps.db);
  const ownPay = createOwnPayRepo(deps.db);
  const jobsFile = {
    searchJobs: deps.searchJobs,
    timeZones: createTimeZoneRepo(deps.db),
    businessNames: deps.businessNames,
    sheets: deps.spreadsheet,
    exportAudit,
  };
  return {
    /** Shared with the queue handler, so both exports build the same file. */
    jobsFile,
    exports,
    getMonthInsights: getMonthInsights({ months }),
    getMonthBreakdowns: getMonthBreakdowns({ breakdowns: createMonthBreakdownsRepo(deps.db) }),
    getMonthByArea: getMonthByArea({ areas: createMonthByAreaRepo(deps.db) }),
    getOwnerInsights: getOwnerInsights({ ownerSums: createOwnerInsightsRepo(deps.db) }),
    getReturningCustomers: getReturningCustomers({ returningSums }),
    getMoneyToActOn: getMoneyToActOn({ moneySums: createMoneyToActOnRepo(deps.db) }),
    getOwnMonth: getOwnMonth({ ownPay }),
    getOwnWeek: getOwnWeek({ ownPay }),
    listCallAgain: listCallAgain({ returningSums }),
    exportJobs: exportJobs(jobsFile),
    queueJobsExport: queueJobsExport({ searchJobs: deps.searchJobs, exports }),
    getExport: getExport({ exports, signer: createExportLinkSigner(deps.storage) }),
    listHistoryMonths: listHistoryMonths({ months: createHistoryMonthsRepo(deps.db) }),
    exportSettlement: exportSettlement({
      settlements: createSettlementExportRepo(deps.db),
      sheets: deps.spreadsheet,
    }),
    listSettleUps: listSettleUps({ settleUps }),
    getSettleUp: getSettleUp({ settleUps }),
    getTechPay: getTechPay({ techPay }),
    exportTechPay: exportTechPay({ techPay, sheets: deps.spreadsheet }),
    exportCompare: exportCompare({
      months,
      searchJobs: deps.searchJobs,
      sheets: deps.spreadsheet,
      exportAudit,
    }),
    getGetStarted: getGetStarted({ getStarted }),
    hideGetStarted: hideGetStarted({ getStarted }),
    confirmGetStartedSetup: confirmGetStartedSetup({ getStarted }),
  };
}

/**
 * The module's queue handlers. `writer` holds the secret key: only the export handler gets it,
 * never the routes (ADR 0015).
 */
export function analyticsQueueHandlers(
  analytics: ReturnType<typeof createAnalyticsModule>,
  deps: { writer: StorageWriter; logger: Logger },
): QueueHandlerEntry[] {
  return [
    queueHandler(
      exportJobsKind,
      buildJobsExport({
        ...analytics.jobsFile,
        exports: analytics.exports,
        writer: createExportFileWriter(deps.writer),
        logger: deps.logger,
      }),
    ),
  ];
}
