// Tech pay on web (F4, F5, F9, F12, B235): the payroll card's rows, its file name and banners. The
// API decides every number and the total; this only words them (the web does no money math).
// Spec: agent-os/specs/2026-12-18-1931-web-reports-tech-pay
import {
  type BusinessActions,
  type Cents,
  formatMoney,
  type TechPay,
  type TechPayExport,
  type TechPayNumbers,
} from "@jovi/shared";
import { t } from "../../i18n";
import { type ExportBanner, jobCount, monthName } from "./insights";

const LOCALE = "en-US";

/** Cents with cents shown; below 0 with the minus sign ("−$3.50"). */
const money = (cents: number) =>
  cents < 0
    ? t("insights.minus", { amount: formatMoney(-cents as Cents, LOCALE) })
    : formatMoney(cents as Cents, LOCALE);

export type TechPayRow = {
  id: string;
  name: string;
  jobs: string;
  revenue: string;
  parts: string;
  share: string;
  total: boolean;
};

const numbersRow = (n: TechPayNumbers) => ({
  jobs: jobCount(n.jobsDone).jobs,
  revenue: money(n.revenueCents),
  parts: money(n.partsPaidBackCents),
  share: money(n.shareCents),
});

/** One row per tech in the API's order, then the Total row as answered. */
export const techPayRows = (pay: TechPay): TechPayRow[] => [
  ...pay.techs.map((line) => ({
    id: line.techId,
    name: line.name ?? t("insights.formerTech"),
    ...numbersRow(line),
    total: false,
  })),
  { id: "total", name: t("insights.techPayTotal"), ...numbersRow(pay.total), total: true },
];

/** "December 2026 · Each tech's share from the percent split, after parts are paid back". */
export const techPaySubtitle = (month: string) =>
  t("insights.techPaySubtitle", { month: monthName(month) });

/** "Jovi · Tech pay · Dec 2026.xlsx". */
export const techPayFileName = (month: string) =>
  t("insights.techPayFileName", { month: monthName(month, "shortYear") });

/** Export payroll shows only with `export.run` (the page already needs every analytics). */
export const mayExportTechPay = (businesses: BusinessActions, businessId: string | null) =>
  businessId !== null && (businesses[businessId] ?? []).includes("export.run");

/** The banner after a payroll export: its own tech count and total share, or failed. */
export function techPayBanner(run: {
  answer: TechPayExport | undefined;
  failed: boolean;
}): ExportBanner | null {
  if (run.failed) {
    return {
      type: "error",
      title: t("insights.exportFailed"),
      body: t("insights.exportFailedBody"),
      retry: true,
    };
  }
  if (!run.answer) return null;
  return {
    type: "success",
    title: t("insights.techPayExported", {
      count: run.answer.techs,
      techs: run.answer.techs.toLocaleString(LOCALE),
      total: money(run.answer.total.shareCents),
    }),
    body: t("insights.exportedBody"),
    retry: false,
  };
}
