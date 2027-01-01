// Settle-ups and One settle-up (F12, B194). The API decides the lists, the totals and the file;
// this builds the asks, the words and the states.
// Spec: agent-os/specs/2026-12-19-0130-phone-settle-ups
import {
  type CallInput,
  type Cents,
  dateTimeFormat,
  exportSettlement,
  formatMoney,
  getSettleUp,
  isRefused,
  listSettleUps,
  type Refused,
  type SettlementExport,
  type SettleUp,
  type SettleUpDetail,
  type SettleUpJob,
  type SettleUpsPage,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import type { ShareDevice } from "../shell";

// One locale for money and dates until the app picks one per user (as history).
const LOCALE = "en-US";

const money = (cents: number) => formatMoney(cents as Cents, LOCALE);

// --- Asks ---

/** The first page (no cursor) or the next one, for every tech (null) or one tech. */
export const askSettleUps = <T>(
  call: (route: typeof listSettleUps, input: CallInput<typeof listSettleUps>) => Promise<T>,
  businessId: string,
  techId: string | null,
  cursor: string | undefined,
) =>
  call(listSettleUps, {
    query: {
      businessId,
      ...(techId !== null && { techId }),
      ...(cursor !== undefined && { cursor }),
    },
  });

export const askSettleUp = <T>(
  call: (route: typeof getSettleUp, input: CallInput<typeof getSettleUp>) => Promise<T>,
  businessId: string,
  settlementId: string,
) =>
  call(getSettleUp, {
    params: { settlementId },
    query: { businessId },
  });

export const nextSettleUpsCursor = (page: SettleUpsPage | Refused): string | undefined =>
  isRefused(page) ? undefined : (page.nextCursor ?? undefined);

// --- Days in the business time zone ---

interface Day {
  year: number;
  month: string;
  day: number;
  weekday: string;
}

function dayOf(iso: string | Date, timeZone: string): Day {
  const parts = dateTimeFormat(LOCALE, {
    year: "numeric",
    month: "short",
    day: "numeric",
    weekday: "short",
    timeZone,
  }).formatToParts(new Date(iso));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: Number(part("year")),
    month: part("month"),
    day: Number(part("day")),
    weekday: part("weekday"),
  };
}

/** "Dec 12" in the business time zone; "Dec 12, 2025" in a year other than now's. */
export function shortDay(iso: string, timeZone: string, now: Date | null): string {
  const day = dayOf(iso, timeZone);
  const year = now === null || day.year === dayOf(now, timeZone).year ? "" : `, ${day.year}`;
  return `${day.month} ${day.day}${year}`;
}

/**
 * "Dec 7–13": the first settled move's day to the close day. One day: "Dec 12"; across months
 * "Nov 30–Dec 6"; across years "Dec 29, 2025–Jan 3". A year other than now's is added at the end.
 */
export function settleUpPeriod(
  firstMoveAt: string,
  closedAt: string,
  timeZone: string,
  now: Date,
): string {
  const from = dayOf(firstMoveAt, timeZone);
  const to = dayOf(closedAt, timeZone);
  const year = to.year === dayOf(now, timeZone).year ? "" : `, ${to.year}`;
  if (from.year !== to.year) {
    return `${from.month} ${from.day}, ${from.year}–${to.month} ${to.day}${year}`;
  }
  if (from.month !== to.month) return `${from.month} ${from.day}–${to.month} ${to.day}${year}`;
  if (from.day !== to.day) return `${from.month} ${from.day}–${to.day}${year}`;
  return `${to.month} ${to.day}${year}`;
}

// --- Settle-ups list ---

/** "Dani paid you" (the tech owed the business), "You paid Carlos", or "All settled". */
export function settleDirection(amountCents: number, name: string): string {
  if (amountCents < 0) return t("settleUps.techPaidYou", { name });
  if (amountCents > 0) return t("settleUps.youPaidTech", { name });
  return t("money.settled");
}

export interface SettleUpRow {
  id: string;
  name: string;
  /** "Dec 7–13 · 9 jobs". */
  period: string;
  amount: string;
  direction: string;
  /** The direction, with the name too when no money moved. */
  title: string;
}

export function settleUpRow(item: SettleUp, timeZone: string, now: Date): SettleUpRow {
  const name = personName(item.techName);
  const direction = settleDirection(item.amountCents, name);
  return {
    id: item.id,
    name,
    period: t("settleUps.rowPeriod", {
      period: settleUpPeriod(item.firstMoveAt, item.closedAt, timeZone, now),
      jobs: t("settleUps.jobs", { count: item.jobs }),
    }),
    amount: money(Math.abs(item.amountCents)),
    direction,
    title: item.amountCents === 0 ? `${name}, ${direction}` : direction,
  };
}

export interface SettleUpGroup {
  key: string;
  /** "December · 3 settle-ups" ("December 2025 · ..." in another year). */
  title: string;
  /** "December", its year too when that is not now's. */
  month: string;
  rows: SettleUpRow[];
}

/** Rows loaded so far, grouped by close month in the business time zone, newest first. */
export function settleUpGroups(items: SettleUp[], timeZone: string, now: Date): SettleUpGroup[] {
  const thisYear = dayOf(now, timeZone).year;
  const monthOf = dateTimeFormat(LOCALE, { month: "long", year: "numeric", timeZone });
  const groups: { key: string; month: string; year: number; items: SettleUp[] }[] = [];
  for (const item of items) {
    const parts = monthOf.formatToParts(new Date(item.closedAt));
    const month = parts.find((p) => p.type === "month")?.value ?? "";
    const year = Number(parts.find((p) => p.type === "year")?.value);
    const key = `${year}-${month}`;
    const last = groups.at(-1);
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, month, year, items: [item] });
  }
  return groups.map((g) => {
    const month = g.year === thisYear ? g.month : `${g.month} ${g.year}`;
    return {
      key: g.key,
      title: t("settleUps.month", { month, count: g.items.length }),
      month,
      rows: g.items.map((item) => settleUpRow(item, timeZone, now)),
    };
  });
}

export interface SettleUpChip {
  techId: string | null;
  label: string;
  selected: boolean;
}

/** "All techs" then each tech with a settle-up. */
export function settleUpChips(
  techs: SettleUpsPage["techs"],
  selected: string | null,
): SettleUpChip[] {
  return [
    { techId: null, label: t("settleUps.allTechs"), selected: selected === null },
    ...techs.map((tech) => ({
      techId: tech.techId,
      label: personName(tech.name),
      selected: tech.techId === selected,
    })),
  ];
}

/** S.3: no action. */
export const settleUpsEmpty = () => ({
  title: t("settleUps.empty"),
  body: t("settleUps.emptyBody"),
});

export type SettleUpsState = "loading" | "offline" | "failed" | "refused" | "empty" | "ready";

/** Which state a settle-ups screen shows. A failed reload keeps what was loaded, a refused one doesn't. */
export function settleUpsState(query: {
  items: readonly unknown[] | Refused | undefined;
  isPending: boolean;
  errorCode: string | null;
  offline: boolean;
}): SettleUpsState {
  if (isRefused(query.items)) return "refused";
  if (query.items) return query.items.length === 0 ? "empty" : "ready";
  if (query.isPending) return "loading";
  return query.offline ? "offline" : "failed";
}

/** The owner's Settle-ups: the business where they see every balance, else none. */
export const canOpenSettleUps = (
  businesses: Readonly<Record<string, readonly string[]>>,
): string | null =>
  Object.keys(businesses)
    .sort()
    .find((id) => businesses[id]?.includes("balance.view_all")) ?? null;

export const settleUpsRoute = () => ({ pathname: "/settle-ups" }) as const;

/** Settle-ups' row in Look back (B381), for someone who sees every balance. */
export const settleUpsLookBack = (businesses: Readonly<Record<string, readonly string[]>>) =>
  canOpenSettleUps(businesses) === null
    ? null
    : ({
        id: "settleUps",
        title: t("settleUps.open"),
        line: t("settleUps.openLine"),
        icon: "wallet",
        href: settleUpsRoute(),
      } as const);

export const settleUpRoute = (settlementId: string) =>
  ({ pathname: "/settle-ups/[settlementId]", params: { settlementId } }) as const;

// --- One settle-up ---

const closeDay = (closedAt: string, timeZone: string, now: Date) => {
  const day = dayOf(closedAt, timeZone);
  const year = day.year === dayOf(now, timeZone).year ? "" : `, ${day.year}`;
  return `${day.weekday}, ${day.month} ${day.day}${year}`;
};

/** Whose side the words take: the owner's (B194, the default) or the tech's own (B317). */
export type SettleUpView = { side: "owner" } | { side: "tech"; businessName: string | null };

const OWNER_VIEW: SettleUpView = { side: "owner" };

/**
 * From the tech's side: "You paid Bright Home" (the tech owed), "Bright Home paid you", or "All
 * settled". With no name, "the business".
 */
export function techSettleDirection(amountCents: number, businessName: string | null): string {
  if (amountCents < 0) {
    return businessName === null
      ? t("mySettleUps.youPaidTheBusiness")
      : t("mySettleUps.youPaid", { business: businessName });
  }
  if (amountCents > 0) {
    return businessName === null
      ? t("mySettleUps.theBusinessPaidYou")
      : t("mySettleUps.paidYou", { business: businessName });
  }
  return t("money.settled");
}

const directionFor = (amountCents: number, name: string, view: SettleUpView) =>
  view.side === "tech"
    ? techSettleDirection(amountCents, view.businessName)
    : settleDirection(amountCents, name);

export function settleUpHeader(detail: SettleUpDetail, now: Date, view = OWNER_VIEW) {
  const { settleUp, timeZone } = detail;
  const name = personName(settleUp.techName);
  const day = closeDay(settleUp.closedAt, timeZone, now);
  const direction = directionFor(settleUp.amountCents, name, view);
  return {
    closedLine:
      settleUp.closedBy === null
        ? t("settleUps.closed", { day })
        : t("settleUps.closedBy", { day, name: personName(detail.closedByName) }),
    title: t("settleUps.headerTitle", {
      name,
      period: settleUpPeriod(settleUp.firstMoveAt, settleUp.closedAt, timeZone, now),
    }),
    subtitle:
      settleUp.amountCents === 0
        ? direction
        : `${direction} ${money(Math.abs(settleUp.amountCents))}`,
  };
}

export interface SettleUpTotalRow {
  key: string;
  label: string;
  value: string;
}

/** The totals card; the last row is the settled amount, never a sum made here. */
export function settleUpTotalRows(detail: SettleUpDetail, view = OWNER_VIEW): SettleUpTotalRow[] {
  const { totals, settleUp } = detail;
  const name = personName(settleUp.techName);
  return [
    { key: "jobsClosed", label: t("settleUps.jobsClosed"), value: String(totals.jobsClosed) },
    { key: "collected", label: t("settleUps.collected"), value: money(totals.collectedCents) },
    { key: "parts", label: t("settleUps.partsPaidBack"), value: money(totals.partsPaidBackCents) },
    {
      key: "share",
      label: view.side === "tech" ? t("mySettleUps.yourShare") : t("settleUps.techShare", { name }),
      value: money(totals.techShareCents),
    },
    {
      key: "paid",
      label: directionFor(settleUp.amountCents, name, view),
      value: money(Math.abs(settleUp.amountCents)),
    },
  ];
}

export interface SettleUpJobRow {
  jobId: string;
  /** "#1043 · Water heater repair". */
  title: string;
  /** "Fri, Dec 12 · cash". */
  subtitle: string;
  amount: string;
}

export function settleUpJobRow(job: SettleUpJob, timeZone: string): SettleUpJobRow {
  const day = job.closedAt === null ? null : dayOf(job.closedAt, timeZone);
  return {
    jobId: job.jobId,
    title: t("settleUps.jobTitle", { number: job.number, type: job.jobType }),
    subtitle: [
      day && `${day.weekday}, ${day.month} ${day.day}`,
      job.paymentMethod && t(`pastJob.money.method.${job.paymentMethod}`),
    ]
      .filter((part) => part !== null)
      .join(", "),
    amount: job.amountCents === null ? "" : money(job.amountCents),
  };
}

/** How many job rows show before "{n} more jobs". */
const FIRST_JOBS = 2;

export function jobsShown(jobs: SettleUpJob[], expanded: boolean, timeZone: string) {
  const shown = expanded ? jobs : jobs.slice(0, FIRST_JOBS);
  const more = jobs.length - shown.length;
  return {
    title: t("settleUps.jobs", { count: jobs.length }),
    rows: shown.map((job) => settleUpJobRow(job, timeZone)),
    moreLabel: more > 0 ? t("settleUps.moreJobs", { count: more }) : null,
  };
}

/** A job row opens the existing read-only past job with its money lines. */
export const settleUpJobRoute = (jobId: string) =>
  ({ pathname: "/job/[jobId]", params: { jobId } }) as const;

// --- Export ---

export type SettleUpExportState = "idle" | "exporting" | "offline" | "failed";

export function settleUpExportState(run: {
  isPending: boolean;
  errorCode: string | null;
  offline: boolean;
}): SettleUpExportState {
  if (run.isPending) return "exporting";
  if (run.offline) return "offline";
  return run.errorCode === null ? "idle" : "failed";
}

/**
 * Export this settle-up: ask exportSettlement, then write the file and open the share sheet. A
 * failed or offline ask throws before any file is written.
 */
export async function runSettleUpExport(
  fetchExport: (
    route: typeof exportSettlement,
    input: CallInput<typeof exportSettlement>,
  ) => Promise<SettlementExport>,
  detail: SettleUpDetail,
  businessId: string,
  device: Pick<ShareDevice, "writeFile" | "share">,
) {
  const answer = await fetchExport(exportSettlement, {
    params: { settlementId: detail.settleUp.id },
    query: { businessId },
  });
  const day = dayOf(detail.settleUp.closedAt, detail.timeZone);
  const name = t("settleUps.fileName", {
    name: personName(detail.settleUp.techName),
    day: `${day.month} ${day.day}, ${day.year}`,
  });
  const uri = await device.writeFile(name, answer.fileBase64);
  await device.share(uri, answer.mimeType);
}
