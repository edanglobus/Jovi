// The words, rows and sizes of customers who come back that both apps show (B465). The API decides every
// number, order and title kind; only two counts are put together here, never money. Each app maps the rows
// to its own parts and adds its links.
// Spec: agent-os/specs/2026-12-26-1610-phone-customers-back/shape.md

import { businessClock } from "../calendar";
import type { CallAgain, ReturningCustomers } from "../contract/analytics";
import { callUrl } from "../phone";
import {
  commonInsightWords,
  insightHead,
  insightSizes,
  keptMoneyWords,
  type OwnerInsightTools,
  wholePercent,
} from "./owner-insights";
import { lastDayOf, monthWord, runningChart } from "./running-chart";

/** Each app's own translator, whole dollars and names. */
export interface ReturningCustomerTools extends Pick<OwnerInsightTools, "t" | "money"> {
  /** Null: the person was removed. */
  personName: (name: string | null) => string;
  /** Null: the customer was saved without a name. */
  customerName: (name: string | null) => string;
}

const MONTHS_IN_YEAR = 12;
const monthNumber = (month: string) =>
  Number(month.slice(0, 4)) * MONTHS_IN_YEAR + Number(month.slice(5));

/**
 * "August" for a last job, in the business time zone. From the same month a year ago on it needs its
 * year: "August 2025".
 */
function lastJobMonth(at: string, timeZone: string, now: Date) {
  const monthOf = (moment: Date) => businessClock(moment, timeZone).day.slice(0, 7);
  const month = monthOf(new Date(at));
  const isOld = monthNumber(monthOf(now)) - monthNumber(month) >= MONTHS_IN_YEAR;
  return monthWord(month, isOld ? "longYear" : "long");
}

type Rate = { firstJobs: number; cameBack: number; rateBasisPoints: number };
type Customer = CallAgain["customers"][number];

export function returningCustomerWords(tools: ReturningCustomerTools) {
  const { t, money, personName, customerName } = tools;
  const { nothingToName, dayName } = commonInsightWords(t);
  const { keptText, unknownLine } = keptMoneyWords(tools);
  const rateText = (basisPoints: number) =>
    t("insights.percent", { percent: wholePercent(basisPoints) });
  const jobsDone = ({ numbers }: ReturningCustomers) =>
    numbers.cameBack.jobsDone + numbers.new.jobsDone;

  // ---- To call again ----

  /** "4 jobs, last in August". */
  const jobsLastIn = (
    { jobsDone: jobs, lastJobAt }: Pick<Customer, "jobsDone" | "lastJobAt">,
    timeZone: string,
    now: Date,
  ) => t("insights.jobsLastIn", { jobs, month: lastJobMonth(lastJobAt, timeZone, now) });

  const customerRow = (one: Customer, timeZone: string, now: Date) => {
    const name = customerName(one.name);
    return {
      id: one.customerId,
      name,
      line: jobsLastIn(one, timeZone, now),
      call: { href: callUrl(one.phone), name: t("insights.callName", { name }) },
    };
  };

  /** The list is as of today: `isEarlier`, the page shows a month before this one. */
  const callTopic = (isEarlier: boolean) =>
    t(isEarlier ? "insights.toCallAgainToday" : "insights.toCallAgain");
  const callAgainHead = ({ total }: CallAgain, isEarlier: boolean) =>
    insightHead(
      callTopic(isEarlier),
      total === 0 ? t("insights.nobodyQuiet") : t("insights.wentQuiet", { count: total }),
    );
  /** One answer has a limit, and the total does not. */
  const seeAll = ({ total, customers }: CallAgain) =>
    t(total > customers.length ? "insights.seeFirst" : "insights.seeAll", {
      count: customers.length,
    });

  // ---- The numbers ----

  /** "20 of 87 jobs came from past customers". */
  const cameFromPast = (returning: ReturningCustomers) => {
    const count = jobsDone(returning);
    return count === 0
      ? t("insights.noJobs")
      : t("insights.cameFromPast", { cameBack: returning.numbers.cameBack.jobsDone, count });
  };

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
      : t("insights.moreBooked", { jobs, more, day: dayName(month, lastDayOf(month), "long") });
  }

  /** The first card: the money kept from past customers, and its line by day. */
  const keptFromPastCard = (returning: ReturningCustomers) => ({
    topic: t("insights.keptFromPast"),
    title: keptText(
      returning.numbers.cameBack.keptCents,
      returning.numbers.cameBack.keptUnknownJobs,
    ),
    line: [jobsLine(returning), unknownLine(returning.numbers.cameBack.keptUnknownJobs)]
      .filter((one) => one !== null)
      .join(". "),
    chart: runningChart({
      month: returning.month,
      monthBefore: returning.before?.month ?? null,
      isRunning: returning.isRunning,
      throughDay: returning.throughDay,
      days: returning.keptByDay,
      centsOf: ({ keptCents }) => keptCents,
      pointTitle: money,
      words: { booked: t("insights.booked"), today: t("insights.today"), dayOfMonth: dayName },
    }),
  });

  function shareTitle({ newAndReturning: { title }, before }: ReturningCustomers) {
    if (title.kind !== "share") return nothingToName(title);
    const share = t("insights.shareFromPast", { share: wholePercent(title.shareBasisPoints) });
    return title.against === null || before === null
      ? share
      : t(`insights.shareAgainst.${title.against}`, { share, month: monthWord(before.month) });
  }

  /** New and returning: six months of jobs, each in two parts with their counts. */
  function shareCard(returning: ReturningCustomers) {
    const { months } = returning.newAndReturning;
    const size = insightSizes(months.map((one) => one.cameBack + one.new));
    const labels = { cameBack: t("insights.cameBack"), new: t("insights.newCustomers") };
    return {
      head: insightHead(t("insights.newAndReturning"), shareTitle(returning)),
      legend: [
        { label: labels.cameBack, tone: "solid" as const },
        { label: labels.new, tone: "gray" as const },
      ],
      columns: months.map((one) => {
        const name = monthWord(one.month);
        const rows = [
          { label: labels.cameBack, value: String(one.cameBack) },
          { label: labels.new, value: String(one.new) },
        ];
        return {
          id: one.month,
          label: monthWord(one.month, "short"),
          title: [name, ...rows.map(({ label, value }) => `${label} ${value}`)].join(" · "),
          // A part too low for its number says it here.
          tip: { title: name, rows },
          top: one.month === returning.month,
          parts: [
            { tone: "solid" as const, size: size(one.cameBack), number: String(one.cameBack) },
            { tone: "gray" as const, size: size(one.new), number: String(one.new) },
          ],
        };
      }),
    };
  }

  // ---- Who and what ----

  /** A bar per row: how many of its first jobs came back. */
  function rateRows<Row extends Rate>(
    rows: readonly Row[],
    named: (row: Row) => { id: string; label: string },
  ) {
    const size = insightSizes(rows.map((row) => row.rateBasisPoints));
    return rows.map((row) => ({
      ...named(row),
      line: t("insights.cameBackOf", { cameBack: row.cameBack, count: row.firstJobs }),
      value: rateText(row.rateBasisPoints),
      size: size(row.rateBasisPoints),
    }));
  }

  type JobTypes = ReturningCustomers["comeBackRate"]["jobTypes"];
  function typeTitle({ title, rows }: JobTypes) {
    if (title === null) return null;
    if (title.kind !== "comes_back_most") return nothingToName(title);
    return t("insights.afterType", {
      type: rows.find((row) => row.jobTypeId === title.jobTypeId)?.name ?? t("insights.jobType"),
      share: wholePercent(title.rateBasisPoints),
    });
  }

  /** What brings people back: the job types of the first jobs. */
  const comeBackTypesCard = ({ comeBackRate: { jobTypes } }: ReturningCustomers) => ({
    head: insightHead(t("insights.bringsBack"), typeTitle(jobTypes)),
    top: jobTypes.title?.kind === "comes_back_most" ? jobTypes.title.jobTypeId : null,
    rows: rateRows(jobTypes.rows, (row) => ({ id: row.jobTypeId, label: row.name })),
  });

  type FirstTechs = ReturningCustomers["comeBackRate"]["techs"];
  function firstTechTitle({ title, rows }: FirstTechs) {
    if (title === null) return null;
    if (title.kind === "not_enough_jobs" || title.kind === "no_jobs") return nothingToName(title);
    const name = personName(rows.find((row) => row.techId === title.techId)?.name ?? null);
    return t(title.kind === "one_tech" ? "insights.oneTech" : "insights.afterTech", { name });
  }

  /** By tech on the first job. */
  const comeBackTechsCard = ({ comeBackRate: { techs } }: ReturningCustomers) => ({
    head: insightHead(t("insights.byFirstTech"), firstTechTitle(techs)),
    top: techs.title?.kind === "comes_back_most" ? techs.title.techId : null,
    rows: rateRows(techs.rows, (row) => ({
      id: row.techId ?? "none",
      label: row.techId === null ? t("insights.unassigned") : personName(row.name),
    })),
  });

  /** Null: the person may not see customers. */
  function bestCustomersTitle({ bestCustomers }: ReturningCustomers) {
    if (!bestCustomers) return null;
    const { title, rows } = bestCustomers;
    if (title.kind !== "used_most") return nothingToName(title);
    return t("insights.usedYou", {
      name: customerName(rows.find((row) => row.customerId === title.customerId)?.name ?? null),
      times: title.jobsDone,
    });
  }

  return {
    lastJobMonth,
    jobsLastIn,
    customerRow,
    callTopic,
    callAgainHead,
    seeAll,
    cameFromPast,
    keptFromPastCard,
    shareTitle,
    shareCard,
    rateText,
    comeBackTypesCard,
    comeBackTechsCard,
    bestCustomersTitle,
  };
}
