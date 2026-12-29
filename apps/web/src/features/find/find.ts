// Find as plain data (B911): what is asked for, and the groups in words.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import {
  businessClock,
  type CustomerSearchPage,
  customerListName,
  type JobListItem,
  type JobSearchPage,
  oneLine,
} from "@jovi/shared";
import type { FindBoxGroup, FindBoxItem } from "@jovi/ui/web";
import { t } from "../../i18n";
import { dayName, type IconName, phoneText, timeText } from "../ui";

export interface FindPage {
  href: string;
  label: string;
  icon: IconName;
}

const LEAST_TYPED = 2;
/** The API takes no more; a pasted text is cut. */
const MOST_TYPED = 100;
/** `searchCustomers` finds a phone from this many digits. */
const LEAST_DIGITS = 4;
const JOBS_SHOWN = 5;

/** What to look for; null: too little typed. A number goes as its digits, so its dashes don't matter. */
export function askOf(typed: string): string | null {
  const text = oneLine(typed).slice(0, MOST_TYPED).trim();
  const digits = text.replace(/\D/g, "");
  const isNumber = /^[\d\s().+-]+$/.test(text) && digits.length >= LEAST_DIGITS;
  if (isNumber) return digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  return text.length >= LEAST_TYPED ? text : null;
}

const street = (address: string | null) => address?.split(",")[0];
const joined = (...parts: (string | null | undefined)[]) =>
  parts.filter((part) => part).join(t("find.between"));

const isOver = ({ status }: JobListItem) => status === "done" || status === "canceled";

/** "1:00 PM" for today, else "Tomorrow, 10:00 AM". */
function whenOf({ start }: JobListItem, now: Date, timeZone: string): string {
  const at = new Date(start);
  const { day } = businessClock(at, timeZone);
  const time = timeText(at, timeZone);
  const isToday = day === businessClock(now, timeZone).day;
  return isToday ? time : t("find.at", { day: dayName(day, now, timeZone), time });
}

export type Found =
  | { kind: "job"; id: string }
  | { kind: "customer"; id: string }
  | { kind: "newJob"; id: string | null }
  | { kind: "page"; id: string };

/** One id for a row of any kind, and back. */
export const rowId = ({ kind, id }: Found): string => `${kind}:${id ?? ""}`;
export function foundOf(row: string): Found {
  const at = row.indexOf(":");
  const id = row.slice(at + 1);
  return { kind: row.slice(0, at), id: id === "" ? null : id } as Found;
}

const more = (count: number) => (count > 0 ? { note: t("find.more", { count }) } : {});

/** The open ones first: a call is almost always about one. */
export function jobsGroup(
  page: JobSearchPage | undefined,
  look: {
    now: Date;
    /** null: not known yet, so no time is said. */
    timeZone: string | null;
    stepOf: (job: JobListItem) => FindBoxItem["endLine"];
  },
): FindBoxGroup {
  const all = page?.items ?? [];
  const inOrder = [...all.filter((job) => !isOver(job)).reverse(), ...all.filter(isOver)];
  const shown = inOrder.slice(0, JOBS_SHOWN);
  const total = page?.totals.reduce((sum, { jobs }) => sum + jobs, 0) ?? 0;
  return {
    id: "jobs",
    label: t("find.jobs"),
    items: shown.map((job) => ({
      id: rowId({ kind: "job", id: job.id }),
      title: job.customerName ?? t("find.jobNumber", { number: job.number }),
      line: joined(job.jobType.name, street(job.address), t("find.number", { number: job.number })),
      ...(look.timeZone && !job.imported && { end: whenOf(job, look.now, look.timeZone) }),
      endLine: look.stepOf(job),
    })),
    ...more(total - shown.length),
  };
}

export function customersGroup(page: CustomerSearchPage | undefined): FindBoxGroup {
  const items = page?.items ?? [];
  return {
    id: "customers",
    label: t("find.customers"),
    items: items.map((one) => ({
      id: rowId({ kind: "customer", id: one.id }),
      title: customerListName(one) ?? phoneText(one.phone),
      line: joined(phoneText(one.phone), street(one.lastAddress), one.lastJob?.jobType),
    })),
    ...more((page?.total ?? 0) - items.length),
  };
}

/** New job, for the first customer that fits when there is one. */
export function actionsGroup(
  customer: { id: string; name: string } | null,
  canCreate: boolean,
): FindBoxGroup {
  const title = customer ? t("find.newJobFor", { name: customer.name }) : t("newJob.open");
  const item = {
    id: rowId({ kind: "newJob", id: customer?.id ?? null }),
    icon: "plus" as const,
    title,
  };
  return { id: "actions", label: t("find.actions"), items: canCreate ? [item] : [] };
}

/** The pages with a word that starts as typed; all of them while nothing is. */
export function pagesGroup(pages: readonly FindPage[], typed: string): FindBoxGroup {
  const wanted = ` ${oneLine(typed).toLowerCase()}`;
  const fits = pages.filter(({ label }) => ` ${label.toLowerCase()}`.includes(wanted));
  return {
    id: "pages",
    label: t("find.pages"),
    items: fits.map(({ href, label, icon }) => ({
      id: rowId({ kind: "page", id: href }),
      title: label,
      icon,
      returnsFocus: true,
    })),
  };
}
