// Needs you on Today in words (B352, design/v4/ux-review/phone-owner-today.png). The API picks and
// orders the rows; this says each one, with its one button and where a tap goes.
// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4
import {
  addDays,
  type Board,
  type BoardJob,
  businessClock,
  type Cents,
  DEFAULT_LOCALE,
  formatDay,
  formatMoney,
  type TodayItem,
} from "@jovi/shared";
import type { ListRowTone } from "@jovi/ui";
import type { Href } from "expo-router";
import { personName, t } from "../../i18n";
import { jobsBusiness, unpaidJobsRoute } from "../job-routes";
import { commas, jobTitle, moneyText } from "../job-words";
import { pastJobRoute } from "../past-job";
import { type BoardView, may, tapJob } from "./view";

type Item<R extends TodayItem["reason"]> = Extract<TodayItem, { reason: R }>;

/** A late job and one with no tech are at their step of the day (day-steps.ts). */
type Waiting = Exclude<TodayItem, { reason: "late" | "no_tech" }>;
const isWaiting = (item: TodayItem): item is Waiting =>
  item.reason !== "late" && item.reason !== "no_tech";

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

function wordsOf(item: Waiting, board: Board, view: BoardView) {
  switch (item.reason) {
    case "not_closed":
      return notClosedRow(item, board, view);
    case "question":
      return questionRow(item, view);
    case "balance":
      return balanceRow(item, board, view);
  }
}

const idOf = (item: Waiting) =>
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
    // Jobs with no price yet have no money to say.
    line:
      totalCents === 0
        ? t("board.unpaidNoPrice")
        : t("board.unpaidLine", { amount: moneyText(totalCents) }),
    tone: "neutral" as const,
    job: null,
    href: null,
    button: isInJobs ? { label, name: nameFor(label, title), href: unpaidJobsRoute } : null,
  };
}

/** What waits beside the day's jobs. Null with nothing: the steps already say how the day stands. */
export function needsYouCard(board: Board, view: BoardView) {
  const rows = board.needsYou.filter(isWaiting).map(
    (item): NeedRow => ({
      id: idOf(item),
      tone: "neutral",
      job: null,
      href: null,
      ...wordsOf(item, board, view),
    }),
  );
  const hidden = board.needsYouCount - board.needsYou.length;
  if (board.unpaid) rows.push(unpaidRow(board.unpaid, view));
  if (rows.length === 0 && hidden <= 0) return null;
  return {
    count: rows.length + hidden,
    rows,
    /** The last line, when the API lists only the first ones. */
    more: hidden > 0 ? t("board.more", { count: hidden }) : null,
  };
}
