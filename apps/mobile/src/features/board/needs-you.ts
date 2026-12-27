// Needs you on Today in words (B352, design/v4/ux-review/phone-owner-today.png). The API picks and
// orders the rows; this says each one, with its one button and where a tap goes.
// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4
import {
  addDays,
  type Board,
  type BoardJob,
  businessClock,
  type Cents,
  callUrl,
  DEFAULT_LOCALE,
  firstNameOf,
  formatDay,
  formatMoney,
  type TodayItem,
} from "@jovi/shared";
import type { ListRowTone } from "@jovi/ui";
import type { Href } from "expo-router";
import { personName, t } from "../../i18n";
import {
  commas,
  dayText,
  jobRowRoute,
  jobsBusiness,
  jobTitle,
  lateLine,
  moneyText,
  noTechLine,
  spanText,
  timeText,
  unpaidJobsRoute,
} from "../job-words";
import { pastJobRoute } from "../past-job";
import { whoTakesItRoute } from "../who-takes-it";
import { type BoardView, may, tapJob } from "./view";

type Item<R extends TodayItem["reason"]> = Extract<TodayItem, { reason: R }>;

/** `url` opens the phone's own app, `href` a page, `job` its Job actions. `name` is read aloud. */
export type NeedButton = { label: string; name: string } & (
  | { url: string }
  | { href: Href }
  | { job: BoardJob }
);

export interface NeedRow {
  id: string;
  title: string;
  /** The customer, the strong part of `title`. */
  lead?: string | undefined;
  line: string;
  tone: ListRowTone;
  button: NeedButton | null;
  /** The job whose Job actions a tap opens. */
  job: BoardJob | null;
  /** The page a tap opens. */
  href: Href | null;
}

const dayOf = (at: string, timeZone: string) => businessClock(new Date(at), timeZone).day;
const nameFor = (button: string, title: string) => t("today.buttonFor", { button, title });

function lateRow({ job, lateSince, techPhone }: Item<"late">, view: BoardView) {
  const title = jobTitle(job);
  const tech = firstNameOf(job.techName) || personName(job.techName);
  // With no set time there is no start to wait for.
  const start = job.scheduledAt ?? lateSince;
  const label = t("board.callTech", { name: tech });
  return {
    title,
    lead: job.customerName ?? undefined,
    ...lateLine({ tech, status: job.status, start, lateSince }, view.now),
    button: techPhone ? { label, name: nameFor(label, title), url: callUrl(techPhone) } : null,
    job: tapJob(job, view),
  };
}

/** Its time, with its day when that is not today; with no set time, how long it waits. */
function whenText({ scheduledAt, since }: BoardJob, { day, timeZone }: Board, now: Date): string {
  if (!scheduledAt) return t("board.waiting", { time: spanText(since, now) });
  const isToday = dayOf(scheduledAt, timeZone) === day;
  return commas([isToday ? null : dayText(scheduledAt, timeZone), timeText(scheduledAt, timeZone)]);
}

function noTechRow({ job }: Item<"no_tech">, board: Board, view: BoardView) {
  const { businessId, businesses, me } = view;
  const title = jobTitle(job);
  const label = t("whoTakesIt.assign");
  const assign = whoTakesItRoute(job, businessId, businesses);
  const when = whenText(job, board, view.now);
  return {
    title,
    lead: job.customerName ?? undefined,
    line: commas([
      job.status === "new" ? t("board.notSent", { when }) : noTechLine(when),
      job.offeredTo > 0 ? t("board.offeredTo", { count: job.offeredTo }) : null,
      job.urgent ? t("board.urgent") : null,
    ]),
    tone: "warning" as const,
    button: assign ? { label, name: nameFor(label, title), href: assign } : null,
    href: jobRowRoute(job, businesses[businessId] ?? [], businessId, me),
  };
}

function notClosedRow(item: Item<"not_closed">, board: Board, view: BoardView) {
  const { jobs, sinceDay, techName } = item;
  const job = tapJob(item.job, view);
  const title = t("board.notClosed", { count: jobs });
  const label = t("board.review");
  const since =
    sinceDay === addDays(board.day, -1)
      ? t("board.fromYesterday")
      : t("board.fromDay", { day: formatDay(sinceDay, DEFAULT_LOCALE) });
  const words = { label, name: nameFor(label, title) };
  // Jobs shows one business only: for another one, Job actions lists these jobs.
  const other = job && { ...words, job };
  const isInJobs = jobsBusiness(view.businesses) === view.businessId;
  return {
    title,
    line: commas([since, techName]),
    button: isInJobs ? { ...words, href: "/jobs" as const } : other,
    job,
  };
}

function questionRow({ job, techName }: Item<"question">, { businessId }: BoardView) {
  const title = t("board.question", { name: personName(techName) });
  const label = t("board.review");
  return {
    title,
    line: jobTitle(job),
    button: { label, name: nameFor(label, title), href: pastJobRoute(job.id, businessId) },
  };
}

function balanceRow(item: Item<"balance">, { timeZone }: Board, view: BoardView) {
  const { balanceCents, jobs: count, settledAt, techId } = item;
  const title = t(balanceCents < 0 ? "board.techOwes" : "board.youOwe", {
    name: personName(item.techName),
    amount: formatMoney(Math.abs(balanceCents) as Cents),
  });
  const label = t("board.settleUp");
  // The tech's balance screen asks before anything is sent.
  const href = `/balances/${view.businessId}/${techId}` as const;
  return {
    title,
    line: settledAt
      ? t("board.balanceJobsSince", {
          count,
          day: formatDay(dayOf(settledAt, timeZone), DEFAULT_LOCALE),
        })
      : t("board.balanceJobs", { count }),
    button: may(view, "settlement.manage") ? { label, name: nameFor(label, title), href } : null,
  };
}

function wordsOf(item: TodayItem, board: Board, view: BoardView) {
  switch (item.reason) {
    case "late":
      return lateRow(item, view);
    case "no_tech":
      return noTechRow(item, board, view);
    case "not_closed":
      return notClosedRow(item, board, view);
    case "question":
      return questionRow(item, view);
    case "balance":
      return balanceRow(item, board, view);
  }
}

const idOf = (item: TodayItem) =>
  `${item.reason}-${item.reason === "balance" ? item.techId : item.job.id}`;

/** Always the last row: the API sends it beside its own, and doesn't count it. */
function unpaidRow({ invoices, totalCents }: NonNullable<Board["unpaid"]>, view: BoardView) {
  const title = t("board.unpaid", { count: invoices });
  const label = t("board.review");
  // Jobs shows one business only: Review must not open another one's jobs.
  const isInJobs = jobsBusiness(view.businesses) === view.businessId;
  return {
    id: "unpaid",
    title,
    line: t("board.unpaidLine", { amount: moneyText(totalCents) }),
    tone: "neutral" as const,
    job: null,
    href: null,
    button: isInJobs ? { label, name: nameFor(label, title), href: unpaidJobsRoute } : null,
  };
}

export function needsYouCard(board: Board, view: BoardView) {
  const rows = board.needsYou.map(
    (item): NeedRow => ({
      id: idOf(item),
      tone: "neutral",
      job: null,
      href: null,
      ...wordsOf(item, board, view),
    }),
  );
  const hidden = board.needsYouCount - rows.length;
  if (board.unpaid) rows.push(unpaidRow(board.unpaid, view));
  return {
    count: rows.length + hidden,
    rows,
    /** The last line, when the API lists only the first ones. */
    more: hidden > 0 ? t("board.more", { count: hidden }) : null,
    empty: rows.length === 0 ? t("board.caughtUp") : null,
  };
}
