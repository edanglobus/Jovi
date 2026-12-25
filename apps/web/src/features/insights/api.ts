// The insights feature's API calls through the web's typed client. A failure throws its code.
import {
  exportCompare,
  exportJobs,
  exportTechPay,
  getExport,
  getMoneyToActOn,
  getMonthInsights,
  getOwnerInsights,
  getReturningCustomers,
  getTechPay,
  type JobFilters,
  listBalances,
  listCallAgain,
  listHistoryMonths,
  listMembers,
  listMyBusinesses,
  type QueueJobsExportBody,
  queueJobsExport,
  searchJobs,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";

export const readMonth = async (query: { businessId: string; month?: string }) =>
  valueOrThrow(await getApi().call(getMonthInsights, { query }));

/** Insights, or one tech's page with `techId` (B458). */
export const readOwnerInsights = async (query: {
  businessId: string;
  month?: string;
  techId?: string;
}) => valueOrThrow(await getApi().call(getOwnerInsights, { query }));

/** What is unpaid and the last estimates, as of today (B463). */
export const readMoneyToActOn = async (query: { businessId: string }) =>
  valueOrThrow(await getApi().call(getMoneyToActOn, { query }));

/** The customers who come back, for one month (B465). */
export const readReturningCustomers = async (query: { businessId: string; month?: string }) =>
  valueOrThrow(await getApi().call(getReturningCustomers, { query }));

/** Good customers who went quiet, as of today (B465). */
export const readCallAgain = async (query: { businessId: string }) =>
  valueOrThrow(await getApi().call(listCallAgain, { query }));

export const readBalances = async (query: { businessId: string }) =>
  valueOrThrow(await getApi().call(listBalances, { query })).balances;

export const readMembers = async (query: { businessId: string }) =>
  valueOrThrow(await getApi().call(listMembers, { query })).members;

export const readBusinessName = async (businessId: string) =>
  valueOrThrow(await getApi().call(listMyBusinesses, {})).businesses.find(
    (business) => business.id === businessId,
  )?.name ?? null;

export const readExport = async (body: JobFilters) =>
  valueOrThrow(await getApi().call(exportJobs, { body }));

/** How many jobs the filters list in their business: one search page of 1, its totals (B303). */
export const countJobs = async (body: JobFilters & { businessId: string }) => {
  const page = valueOrThrow(await getApi().call(searchJobs, { body: { ...body, limit: 1 } }));
  return page.totals
    .filter((line) => line.businessId === body.businessId)
    .reduce((sum, line) => sum + line.jobs, 0);
};

/** Queues a big export (B173); the same id again answers the same. */
export const queueExport = async (body: QueueJobsExportBody) =>
  valueOrThrow(await getApi().call(queueJobsExport, { body })).export;

/** A queued export's state, never its link (a signed link is not kept). */
export const readSavedExport = async (exportId: string, businessId: string) =>
  valueOrThrow(await getApi().call(getExport, { params: { exportId }, query: { businessId } }))
    .export;

export const readHistoryMonths = async (query: { businessId: string }) =>
  valueOrThrow(await getApi().call(listHistoryMonths, { query }));

export const readTechPay = async (query: { businessId: string; month?: string }) =>
  valueOrThrow(await getApi().call(getTechPay, { query }));

export const readTechPayExport = async (body: { businessId: string; month: string }) =>
  valueOrThrow(await getApi().call(exportTechPay, { body }));

export const readCompareExport = async (body: {
  businessId: string;
  month: string;
  with: string;
}) => valueOrThrow(await getApi().call(exportCompare, { body }));
