// The owner's day as a phone shows it, in both apps (B899, B951, design/v4/servlex-look/4-day-that-feels-alive.webp):
// the four counts, the day's money, and the words of a job's row. Each app draws them.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the owner; Web on a phone)

import { businessClock } from "./calendar/calendar";
import { DEFAULT_LOCALE } from "./constants/locales";
import type { Board, BoardJob } from "./contract/jobs";
import { type DayTools, dayMoneyText, dayTech, dayTypeAndPlace } from "./day-card";
import { formatDate, formatTime } from "./format/date";
import { shortAddress } from "./format/short-address";
import { STEP_LOOK, type StepColor, type StepLook } from "./job-steps";
import type { OtherAmount } from "./other-amount";
import type { DayJob, DayStep, OwnerDay } from "./owner-day";
import { paidCents } from "./tax";

const TILES = {
  needsTech: ["needs_tech"],
  underWay: ["on_the_way", "arrived"],
  comingUp: ["offered", "accepted"],
  done: ["done"],
} as const satisfies Record<string, readonly DayStep[]>;
export type DayTileId = keyof typeof TILES;
const TILE_IDS = Object.keys(TILES) as DayTileId[];

const TILE_LOOK = {
  needsTech: STEP_LOOK.needs_tech,
  underWay: STEP_LOOK.on_the_way,
  comingUp: STEP_LOOK.accepted,
  done: STEP_LOOK.done,
};

/** The steps whose jobs a tile counts and shows. */
export const dayTileSteps = (id: DayTileId): readonly DayStep[] => TILES[id];

export interface DayTile extends StepLook {
  id: DayTileId;
  label: string;
  count: number;
  /** Read aloud: "Needs a tech, 2 jobs". */
  spoken: string;
  /** Only its jobs show now. */
  on: boolean;
}

/** The four counts, always there (B996); a business of one has no techs, so its first says "Not taken". */
export function dayTiles(
  { steps, worksAlone }: Pick<OwnerDay, "steps" | "worksAlone">,
  only: DayTileId | null,
  { t }: Pick<DayTools, "t">,
): DayTile[] {
  return TILE_IDS.map((id) => {
    const isOf = dayTileSteps(id);
    const count = steps
      .filter(({ step }) => isOf.includes(step))
      .reduce((total, { jobs }) => total + jobs.length, 0);
    const label = t(id === "needsTech" && worksAlone ? "day.tile.notTaken" : `day.tile.${id}`);
    const spoken = t("day.tile.spoken", { label, count });
    return { id, label, count, spoken, ...TILE_LOOK[id], on: id === only };
  });
}

export interface DayNumberWords {
  label: string;
  value: string;
  isTheirs?: boolean;
  /** What a press turns it into, and back. */
  other?: OtherAmount;
}

/**
 * Booked is what today's jobs that are not finished will bring, with tax (B1004); a closed one is in Paid so far once
 * it is paid. An API from before it counts the finished ones too.
 */
const bookedOf = ({ booked, bookedCents }: Board["totals"]): number =>
  booked?.withTaxCents ?? bookedCents;
export const dayBooked = (totals: Board["totals"]): string => dayMoneyText(bookedOf(totals));

const paidOf = ({
  totals: { paidCents },
  revenueCents,
}: Pick<Board, "totals" | "revenueCents">): number | null =>
  paidCents === undefined ? revenueCents : paidCents;

/** What came in, with tax, or null for who may not see it. */
export function dayPaid(board: Pick<Board, "totals" | "revenueCents">): string | null {
  const paid = paidOf(board);
  return paid === null ? null : dayMoneyText(paid);
}

/** From here up the cents are left out of the low card: three amounts stand side by side on a phone. */
const LONG_CENTS = 10_000_00;
const shortMoney = (cents: number): string =>
  dayMoneyText(Math.abs(cents) < LONG_CENTS ? cents : Math.round(cents / 100) * 100);

/** Booked, paid so far and left for the owner; the last two only for who may see them. */
export function dayNumbers(
  board: Pick<Board, "totals" | "revenueCents">,
  { t }: Pick<DayTools, "t">,
): DayNumberWords[] {
  const { leftCents, leftWithTaxCents } = board.totals;
  // With no tax both are the same, so there is nothing to see.
  const hasTax = typeof leftWithTaxCents === "number" && leftWithTaxCents !== leftCents;
  const withTax = hasTax
    ? {
        other: {
          label: t("day.money.leftWithTax"),
          value: shortMoney(leftWithTaxCents),
          see: t("day.money.seeWithTax"),
          back: t("day.money.seeWithoutTax"),
        },
      }
    : {};
  const paid = paidOf(board);
  return [
    { label: t("day.money.booked"), value: shortMoney(bookedOf(board.totals)) },
    ...(paid === null ? [] : [{ label: t("day.money.paid"), value: shortMoney(paid) }]),
    ...(leftCents === null
      ? []
      : [{ label: t("day.money.left"), value: shortMoney(leftCents), isTheirs: true, ...withTax }]),
  ];
}

/** What stands beside the customer's name: a line under it, and the time or the money over who has the job. */
export interface DayRowWords {
  line?: string;
  end?: { top?: string; under?: string; underColor?: StepColor };
}

export interface DayRowOf {
  board: Pick<Board, "day" | "timeZone">;
  now: Date;
  tools: DayTools;
}

const commas = (parts: readonly (string | null | undefined)[]) =>
  parts.filter(Boolean).join(", ") || undefined;

const hourOf = (at: string, timeZone: string) =>
  formatTime(at, { locale: DEFAULT_LOCALE, timeZone });

/** "2:15 PM", its day too when that is not today; undefined with no set time. */
export function dayRowTime(
  { scheduledAt }: Pick<BoardJob, "scheduledAt">,
  { day, timeZone }: DayRowOf["board"],
): string | undefined {
  if (!scheduledAt) return undefined;
  const isToday = businessClock(new Date(scheduledAt), timeZone).day === day;
  const date = isToday
    ? null
    : formatDate(scheduledAt, { locale: DEFAULT_LOCALE, timeZone, show: "monthDay" });
  return commas([date, hourOf(scheduledAt, timeZone)]);
}

/** What was paid, or what is still to pay; nothing for who may not see money. */
function doneMoney(job: BoardJob, { t }: DayTools): string | undefined {
  const { notPaid } = job;
  const paid = paidCents(job);
  if (notPaid) {
    return notPaid.totalCents === null
      ? t("day.notPaid")
      : t("day.owed", { amount: dayMoneyText(notPaid.totalCents) });
  }
  return paid === null ? undefined : dayMoneyText(paid);
}

const withTop = (top: string | undefined) => (top ? { top } : {});

function endOf(
  { job, step, isMine, late }: DayJob,
  { board, tools }: DayRowOf,
): DayRowWords["end"] {
  const { t, span } = tools;
  if (step === "done") {
    return {
      ...withTop(doneMoney(job, tools)),
      ...(job.techId && !isMine && { under: dayTech(job, tools) }),
    };
  }
  const base = withTop(dayRowTime(job, board));
  if (step === "offered") return { ...base, under: t("day.sentTo", { count: job.offeredTo }) };
  if (late) {
    const time = span(late.since);
    const under = isMine
      ? t("day.lateBy", { time })
      : t("day.lateRow", { name: dayTech(job, tools), time });
    return { ...base, under, underColor: "late" };
  }
  return isMine ? base : { ...base, under: dayTech(job, tools) };
}

/** A job under the title of its step. One with no tech has its time in the line: at its end is the button. */
export function dayRowWords(one: DayJob, of: DayRowOf): DayRowWords {
  const { job, step } = one;
  const { board, now, tools } = of;
  if (step !== "needs_tech") {
    const line = dayTypeAndPlace(job);
    const end = endOf(one, of);
    return { ...(line && { line }), ...(end && { end }) };
  }
  const isAhead = job.scheduledAt !== null && Date.parse(job.scheduledAt) > now.getTime();
  const waits = tools.t("day.waiting", { time: tools.span(job.scheduledAt ?? job.since) });
  const line = commas([
    isAhead ? dayRowTime(job, board) : waits,
    job.customerName ? job.jobType.name : null,
    job.urgent ? tools.t("day.urgent") : null,
  ]);
  return line ? { line } : {};
}

/** A job under My jobs. `stepWord`: null when its next step stands at the end as a button, so the time is in the line. */
export function dayOwnRowWords(
  { job, step, late }: DayJob,
  { board, tools }: DayRowOf,
  stepWord: string | null,
): DayRowWords {
  const time = dayRowTime(job, board);
  if (stepWord === null) {
    const line = commas([time, job.address ? shortAddress(job.address) : job.jobType.name]);
    return line ? { line } : {};
  }
  const line = dayTypeAndPlace(job);
  const under = late
    ? {
        under: tools.t("day.lateBy", { time: tools.span(late.since) }),
        underColor: "late" as const,
      }
    : { under: stepWord, underColor: STEP_LOOK[step].color };
  return { ...(line && { line }), end: { ...withTop(time), ...under } };
}
