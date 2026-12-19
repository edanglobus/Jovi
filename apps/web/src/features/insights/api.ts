// The insights feature's API calls through the web's typed client. A failure throws its code.
import {
  exportCompare,
  exportJobs,
  exportTechPay,
  getMonthBreakdowns,
  getMonthInsights,
  getTechPay,
  type JobFilters,
  listHistoryMonths,
} from "@jovi/shared";
import { getApi } from "../../api";
import { valueOrThrow } from "../../api-failure";

export const readMonth = async (query: { businessId: string; month?: string }) =>
  valueOrThrow(await getApi().call(getMonthInsights, { query }));

export const readBreakdowns = async (query: { businessId: string; month?: string }) =>
  valueOrThrow(await getApi().call(getMonthBreakdowns, { query }));

export const readExport = async (body: JobFilters) =>
  valueOrThrow(await getApi().call(exportJobs, { body }));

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
