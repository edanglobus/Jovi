// What the card "Customers who come back" and its page say (B465). The API decides every number, order and
// title kind; only two counts are put together here, never money.
// Spec: agent-os/specs/2026-12-24-0730-web-customers-come-back/shape.md
import {
  businessClock,
  type CallAgain,
  COME_BACK_MONTHS,
  callUrl,
  insightHead,
  insightSizes,
  lastDayOf,
  QUIET_MONTHS,
  type ReturningCustomers,
  runningChart,
} from "@jovi/shared";
import type { BarListRow, ColumnChartColumn, RankTableRow, StatStripItem } from "@jovi/ui/web";
import { personName, t } from "../../i18n";
import { monthName, showNumber } from "./insights";
import { money } from "./owner";

/** `/insights/customers`, on the same month. */
export const customersHref = (month: string) => `/insights/customers?month=${month}`;

/** Whole percent, or jobs of a hundred, from basis points (2299 is 23). */
const percent = (basisPoints: number) => Math.round(basisPoints / 100);
const dayName = (month: string, day: number, form: "monthOnly" | "short" = "short") =>
  t("insights.dayOfMonth", { month: monthName(month, form), day });
const nameText = (name: string | null) => name ?? t("customers.noName");
const jobsDone = ({ numbers }: ReturningCustomers) =>
  numbers.cameBack.jobsDone + numbers.new.jobsDone;
const nothingToName = ({ kind }: { kind: "not_enough_jobs" | "no_jobs" }) =>
  t(kind === "no_jobs" ? "insights.noJobs" : "insights.notEnoughJobs");

const MONTHS_IN_YEAR = 12;
const monthNumber = (month: string) =>
  Number(month.slice(0, 4)) * MONTHS_IN_YEAR + Number(month.slice(5));

/**
 * "August" for a last job, in the business time zone. From the same month a year ago on it needs its
 * year: "August 2025".
 */
export function lastJobMonth(at: string, timeZone: string, now: Date) {
  const monthOf = (moment: Date) => businessClock(moment, timeZone).day.slice(0, 7);
  const month = monthOf(new Date(at));
  const isOld = monthNumber(monthOf(now)) - monthNumber(month) >= MONTHS_IN_YEAR;
  return monthName(month, isOld ? "long" : "monthOnly");
}

// ---- To call again ----

const CARD_NAMES = 3;
/** Rows on the page before "See all". */
export const SHORT_LIST = 5;

const callTopic = (isEarlier: boolean) =>
  t(isEarlier ? "insights.toCallAgainToday" : "insights.toCallAgain");

const personRow = (
  { customerId, name, phone, jobsDone: jobs, lastJobAt }: CallAgain["customers"][number],
  timeZone: string,
  now: Date,
) => ({
  id: customerId,
  name: nameText(name),
  line: t("insights.jobsLastIn", { jobs, month: lastJobMonth(lastJobAt, timeZone, now) }),
  call: { href: callUrl(phone), name: t("insights.callName", { name: nameText(name) }) },
});

/** The list is as of today: `isEarlier`, the page shows a month before this one. */
export function callAgainCard(
  { total, customers, timeZone }: CallAgain,
  isEarlier: boolean,
  now: Date,
) {
  return {
    head: insightHead(
      callTopic(isEarlier),
      total === 0 ? t("insights.nobodyQuiet") : t("insights.wentQuiet", { count: total }),
    ),
    rows: customers.map((one) => personRow(one, timeZone, now)),
    // One answer has a limit, and the total does not.
    seeAll: t(total > customers.length ? "insights.seeFirst" : "insights.seeAll", {
      count: customers.length,
    }),
  };
}

/** The card on Insights; no list: the person may not see customers. */
export function comeBackCard(
  returning: ReturningCustomers,
  callAgain: CallAgain | undefined,
  isEarlier: boolean,
  now: Date,
) {
  const count = jobsDone(returning);
  const rows = (callAgain?.customers ?? [])
    .slice(0, CARD_NAMES)
    .map((one) => personRow(one, callAgain?.timeZone ?? returning.timeZone, now));
  return {
    head: insightHead(
      t("insights.comeBack"),
      count === 0
        ? t("insights.noJobs")
        : t("insights.cameFromPast", { cameBack: returning.numbers.cameBack.jobsDone, count }),
    ),
    line: isEarlier && rows.length > 0 ? t("insights.toCallAgainToday") : null,
    rows,
    href: customersHref(returning.month),
  };
}

// ---- The page: numbers ----

/** "20 of 87 jobs, and 3 more booked by December 31". */
function jobsLine(returning: ReturningCustomers) {
  const { numbers, expected, month } = returning;
  const jobs = t("insights.jobsOf", {
    cameBack: numbers.cameBack.jobsDone,
    count: jobsDone(returning),
  });
  const more = expected ? expected.jobsAdded + expected.jobsWithoutPrice : 0;
  return more === 0
    ? jobs
    : t("insights.moreBooked", { jobs, more, day: dayName(month, lastDayOf(month), "monthOnly") });
}

/** The first card: the money kept from past customers, and its line by day. */
export const keptFromPastCard = (returning: ReturningCustomers) => ({
  topic: t("insights.keptFromPast"),
  title: money(returning.numbers.cameBack.keptCents),
  line: jobsLine(returning),
  chart: {
    ...runningChart({
      month: returning.month,
      monthBefore: returning.before?.month ?? null,
      isRunning: returning.isRunning,
      throughDay: returning.throughDay,
      days: returning.keptByDay,
      centsOf: ({ keptCents }) => keptCents,
      pointTitle: money,
      words: { booked: t("insights.booked"), today: t("insights.today"), dayOfMonth: dayName },
    }),
    dayLabel: t("insights.dayLabel"),
  },
});

function shareTitle({ newAndReturning: { title }, before }: ReturningCustomers) {
  if (title.kind !== "share") return nothingToName(title);
  const share = t("insights.shareFromPast", { share: percent(title.shareBasisPoints) });
  return title.against === null || before === null
    ? share
    : t(`insights.shareAgainst.${title.against}`, {
        share,
        month: monthName(before.month, "monthOnly"),
      });
}

/** New and returning: six months of jobs, each in two parts with their counts. */
export function shareCard(returning: ReturningCustomers) {
  const { months } = returning.newAndReturning;
  const size = insightSizes(months.map((one) => one.cameBack + one.new));
  const labels = { cameBack: t("insights.cameBack"), new: t("insights.newCustomers") };
  return {
    head: insightHead(t("insights.newAndReturning"), shareTitle(returning)),
    legend: [
      { label: labels.cameBack, tone: "solid" as const },
      { label: labels.new, tone: "gray" as const },
    ],
    columns: months.map((one): ColumnChartColumn => {
      const name = monthName(one.month, "monthOnly");
      const rows = [
        { label: labels.cameBack, value: String(one.cameBack) },
        { label: labels.new, value: String(one.new) },
      ];
      return {
        id: one.month,
        label: monthName(one.month, "short"),
        title: [name, ...rows.map(({ label, value }) => `${label} ${value}`)].join(" · "),
        // A part too low for its number says it here.
        tip: { title: name, rows },
        top: one.month === returning.month,
        parts: [
          { tone: "solid", size: size(one.cameBack), number: String(one.cameBack) },
          { tone: "gray", size: size(one.new), number: String(one.new) },
        ],
      };
    }),
  };
}

/** "17 by Nov 22" while the month runs, "17 in October" once it is over. */
function jobsBefore({ before, isRunning }: ReturningCustomers) {
  if (!before) return null;
  const value = String(before.cameBack.jobsDone);
  return isRunning
    ? t("insights.byDay", { value, day: dayName(before.month, before.throughDay) })
    : t("insights.inMonth", { value, month: monthName(before.month, "monthOnly") });
}

/** The four numbers. */
export function customerNumberItems(returning: ReturningCustomers): StatStripItem[] {
  const { numbers, comeBackRate, callAgain, isRunning } = returning;
  const { firstJobs, cameBack, rateBasisPoints } = comeBackRate;
  const newAverage = numbers.new.averageCents;
  const item = (label: string, value: string, line: string | null) => ({
    label,
    value,
    ...(line !== null && { line }),
  });
  return [
    item(t("insights.jobsFromPast"), String(numbers.cameBack.jobsDone), jobsBefore(returning)),
    item(
      t("insights.theirAverage"),
      showNumber("money", numbers.cameBack.averageCents),
      newAverage === null ? null : t("insights.forNewCustomers", { amount: money(newAverage) }),
    ),
    item(
      t("insights.cameBackIn", { months: COME_BACK_MONTHS }),
      rateBasisPoints === null ? t("insights.noValue") : rateText(rateBasisPoints),
      firstJobs === 0 ? null : t("insights.ofFirstJobs", { cameBack, count: firstJobs }),
    ),
    item(
      callTopic(!isRunning),
      String(callAgain),
      t("insights.quietFor", { months: QUIET_MONTHS }),
    ),
  ];
}

const rateText = (basisPoints: number) => t("insights.percent", { percent: percent(basisPoints) });

// ---- The page: who and what ----

/** Your best customers; null: the person may not see customers. */
export function bestCustomersCard({ bestCustomers, timeZone }: ReturningCustomers, now: Date) {
  if (!bestCustomers) return null;
  const { title, rows } = bestCustomers;
  const says =
    title.kind === "used_most"
      ? t("insights.usedYou", {
          name: nameText(rows.find((row) => row.customerId === title.customerId)?.name ?? null),
          times: title.jobsDone,
        })
      : nothingToName(title);
  return {
    head: insightHead(t("insights.bestCustomers"), says),
    columns: [
      t("insights.customer"),
      t("insights.jobs"),
      t("insights.lastJob"),
      t("insights.charged"),
    ],
    rows: rows.map(
      (row): RankTableRow => ({
        id: row.customerId,
        label: nameText(row.name),
        avatar: nameText(row.name),
        cells: [
          { text: showNumber("count", row.jobsDone) },
          { text: lastJobMonth(row.lastJobAt, timeZone, now), quiet: true },
          { text: money(row.chargedCents) },
        ],
      }),
    ),
  };
}

type Rate = { firstJobs: number; cameBack: number; rateBasisPoints: number };

/** A bar per row: how many of its first jobs came back. */
function rateRows<Row extends Rate>(
  rows: readonly Row[],
  named: (row: Row) => { id: string; label: string },
): BarListRow[] {
  const size = insightSizes(rows.map((row) => row.rateBasisPoints));
  return rows.map((row) => ({
    ...named(row),
    line: t("insights.cameBackOf", { cameBack: row.cameBack, count: row.firstJobs }),
    value: rateText(row.rateBasisPoints),
    size: size(row.rateBasisPoints),
  }));
}

/** What brings people back: the job types of the first jobs. */
export function comeBackTypesCard({ comeBackRate: { jobTypes } }: ReturningCustomers) {
  const { title, rows } = jobTypes;
  const best = title?.kind === "comes_back_most" ? title : null;
  const says = best
    ? t("insights.afterType", {
        type: rows.find((row) => row.jobTypeId === best.jobTypeId)?.name ?? t("insights.jobType"),
        share: percent(best.rateBasisPoints),
      })
    : title && title.kind !== "comes_back_most"
      ? nothingToName(title)
      : null;
  return {
    head: insightHead(t("insights.bringsBack"), says),
    top: best?.jobTypeId ?? null,
    rows: rateRows(rows, (row) => ({ id: row.jobTypeId, label: row.name })),
  };
}

type FirstTechs = ReturningCustomers["comeBackRate"]["techs"];

function firstTechTitle({ title, rows }: FirstTechs) {
  if (title === null) return null;
  if (title.kind === "not_enough_jobs" || title.kind === "no_jobs") return nothingToName(title);
  const name = personName(rows.find((row) => row.techId === title.techId)?.name ?? null);
  return t(title.kind === "one_tech" ? "insights.oneTech" : "insights.afterTech", { name });
}

/** By tech on the first job; the note says which months both cards count. */
export function comeBackTechsCard({ comeBackRate }: ReturningCustomers) {
  const { techs, fromMonth, toMonth } = comeBackRate;
  return {
    head: insightHead(t("insights.byFirstTech"), firstTechTitle(techs)),
    top: techs.title?.kind === "comes_back_most" ? techs.title.techId : null,
    rows: rateRows(techs.rows, (row) => ({
      id: row.techId ?? "none",
      label: row.techId === null ? t("insights.unassigned") : personName(row.name),
    })),
    note: t("insights.rateMonths", {
      from: monthName(fromMonth, "monthOnly"),
      to: monthName(toMonth, "monthOnly"),
      months: COME_BACK_MONTHS,
    }),
  };
}
