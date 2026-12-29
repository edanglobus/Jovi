// Find as plain data (B911): what is asked for, and the groups in words.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import {
  businessClock,
  type CustomerSearchPage,
  customerListName,
  foundJobs,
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

const street = (address: string | null) => address?.split(",")[0];
const joined = (...parts: (string | null | undefined)[]) =>
  parts.filter((part) => part).join(t("find.between"));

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

export function jobsGroup(
  page: JobSearchPage | undefined,
  look: {
    now: Date;
    /** null: not known yet, so no time is said. */
    timeZone: string | null;
    stepOf: (job: JobListItem) => FindBoxItem["endLine"];
  },
): FindBoxGroup {
  const { shown, more: rest } = foundJobs(page);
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
    ...more(rest),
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
