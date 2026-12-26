// The This month drill (B266): a breakdown bar opens /jobs with the month and one value in the URL
// search, e.g. /jobs?month=2026-11&payment=cash. This month makes the links, the jobs page reads
// them; the shape lives here so neither feature imports the other.
// Spec: agent-os/specs/2026-12-18-2201-month-drilldown
import {
  DAY_HOURS,
  isUuid,
  type LeadSource,
  leadSources,
  type PaymentMethod,
  paymentMethods,
  WEEKDAYS,
} from "@jovi/shared";
import { t } from "../../i18n";

/** The month (yyyy-mm, business time) and at most one value; a month only is its done jobs. */
export type JobsDrill = {
  month: string;
  payment?: PaymentMethod;
  source?: LeadSource;
  /** 0 Sunday to 6, of the job start in the business time zone. */
  weekday?: number;
  /** 0 to 23, of the job start in the business time zone. */
  hour?: number;
  tech?: string;
  jobType?: string;
  /** The jobs What got away counts: canceled in the month, not by mistake (B523). */
  gotAway?: true;
};

/** The value keys in URL order (after `month`). */
const VALUE_KEYS = ["payment", "source", "weekday", "hour", "tech", "jobType", "gotAway"] as const;
type ValueKey = (typeof VALUE_KEYS)[number];

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** A whole number in [0, below), as the router gives it (number) or as text. */
const wholeBelow = (value: unknown, below: number): number | undefined => {
  const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof number === "number" && Number.isInteger(number) && number >= 0 && number < below
    ? number
    : undefined;
};

const oneOf = <T extends string>(list: readonly T[], value: unknown): T | undefined =>
  list.find((one) => one === value);

const uuid = (value: unknown) => (typeof value === "string" && isUuid(value) ? value : undefined);

const READ: Record<ValueKey, (value: unknown) => string | number | true | undefined> = {
  payment: (value) => oneOf(paymentMethods, value),
  source: (value) => oneOf(leadSources, value),
  weekday: (value) => wholeBelow(value, WEEKDAYS),
  hour: (value) => wholeBelow(value, DAY_HOURS),
  tech: uuid,
  jobType: uuid,
  gotAway: (value) => (value === true || value === "true" ? true : undefined),
};

/** The drill in a router search, or null when the month or the value is wrong, or two values. */
export function jobsDrillSearch(search: Record<string, unknown>): JobsDrill | null {
  const { month } = search;
  if (typeof month !== "string" || !MONTH.test(month)) return null;
  const given = VALUE_KEYS.filter((key) => search[key] !== undefined);
  const [key] = given;
  if (key === undefined) return { month };
  if (given.length > 1) return null;
  const value = READ[key](search[key]);
  return value === undefined ? null : ({ month, [key]: value } as JobsDrill);
}

/** The value key a drill holds, if any. */
export const drillKey = (drill: JobsDrill): ValueKey | undefined =>
  VALUE_KEYS.find((key) => drill[key] !== undefined);

/** "/jobs?month=2026-11&payment=cash": month first, the value after it. */
export function jobsDrillHref(drill: JobsDrill): string {
  const key = drillKey(drill);
  const value = key === undefined ? "" : `&${key}=${encodeURIComponent(String(drill[key]))}`;
  return `/jobs?month=${drill.month}${value}`;
}

/** "November 2026". Months are labels, so no time zone shift. */
export const drillMonthName = (month: string) =>
  new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );

/** The Jobs table on its Unpaid view (B463); `linkedView` in the jobs feature reads it. */
export const UNPAID_JOBS_HREF = "/jobs?view=unpaid";

/** The jobs of the Estimates card's Waiting row (B594); `jobsPageDrill` in the jobs feature reads it. */
export const ESTIMATES_WAITING_HREF = "/jobs?estimates=waiting";

/** Jobs with this job's panel open (B438); `businessId` only when it isn't the one Jobs shows (B708). */
export const jobHref = (jobId: string, businessId?: string) =>
  `/jobs?job=${encodeURIComponent(jobId)}${businessId ? `&business=${businessId}` : ""}`;

const NOON = 12;
const clockHour = (hour: number) => hour % NOON || NOON;
const half = (hour: number) => t(hour % DAY_HOURS >= NOON ? "ui.drill.pm" : "ui.drill.am");

/** "9 to 10 AM", "11 AM to 12 PM": the hour the jobs start in. */
export function hourName(hour: number): string {
  const end = hour + 1;
  return half(hour) === half(end)
    ? t("ui.drill.hours", { from: clockHour(hour), to: clockHour(end), half: half(hour) })
    : t("ui.drill.hoursAcross", {
        from: clockHour(hour),
        fromHalf: half(hour),
        to: clockHour(end),
        toHalf: half(end),
      });
}

/** Names the page knows; a tech or job type it does not know reads "Technician" or "Job type". */
export type DrillNames = {
  techs: { id: string; name: string }[];
  jobTypes: { id: string; name: string }[];
};

const nameIn = (list: { id: string; name: string }[], id: string) =>
  list.find((one) => one.id === id)?.name;

/** The drill's value in words ("Cash", "Saturday", "9 to 10 AM", "Dani"); null for a month only. */
export function drillValueName(drill: JobsDrill, names: DrillNames): string | null {
  if (drill.payment) return t(`jobs.payment.${drill.payment}`);
  if (drill.source) return t(`jobs.detail.source.${drill.source}`);
  if (drill.weekday !== undefined) return t(`insights.day.${drill.weekday}` as "insights.day.0");
  if (drill.hour !== undefined) return hourName(drill.hour);
  if (drill.tech) return nameIn(names.techs, drill.tech) ?? t("ui.drill.tech");
  if (drill.jobType) return nameIn(names.jobTypes, drill.jobType) ?? t("ui.drill.jobType");
  if (drill.gotAway) return t("insights.gotAway");
  return null;
}
