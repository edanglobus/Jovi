// The rows and links of Insights and one tech's page (B460). The words, titles and sizes both apps show are
// `ownerInsightWords` in `@jovi/shared` (B461); here is what only the web has: links, tables, hover tips,
// the dollar scale and one tech's own titles. The API decides every number.
// Spec: agent-os/specs/2026-12-23-0012-web-insights/shape.md
import {
  firstNameOf,
  hasNoJobs,
  insightHead as head,
  type InsightNumbers,
  insightSizes,
  monthChoices,
  type OwnerInsights,
  ownerInsightWords,
} from "@jovi/shared";
import type {
  BarListRow,
  ColumnChartColumn,
  RankTableRow,
  RunningChartProps,
  StatStripItem,
} from "@jovi/ui/web";
import { personName, t } from "../../i18n";
import { drillMonthName, type JobsDrill, jobsDrillHref } from "../ui";
import { monthName, showNumber } from "./insights";

export { hasNoJobs };

const LOCALE = "en-US";

/** Whole dollars, with a real minus below 0. */
export const money = (cents: number) =>
  cents < 0
    ? t("insights.minus", { amount: showNumber("money", -cents) })
    : showNumber("money", cents);

const words = ownerInsightWords({
  t,
  money,
  personName,
  sourceName: (source) => t(`jobs.detail.source.${source}`),
  methodName: (method) => t(`jobs.payment.${method}`),
  reasonName: (reason) => t(`jobs.cancel.${reason}`),
});
export const { beforeLine, dayName, firstJobsCards, nothingToName } = words;

/** "December so far" while the month runs, else "November". */
const monthLabel = (insights: OwnerInsights, month: string, form: "monthOnly" | "short") => {
  const name = monthName(month, form);
  return insights.isRunning && month === insights.month
    ? t("insights.soFar", { month: name })
    : name;
};

/** The first name of the page's tech, whose whole name is its title; null for the whole business. */
const techOf = ({ tech }: OwnerInsights) =>
  tech ? firstNameOf(tech.name) || personName(tech.name) : null;

const wholeDollars = (cents: number) => Math.round(cents / 100) * 100;

/** Where the first jobs' money went; null while there is none, or a file doesn't say what was kept. */
export function firstMoney({
  chargedCents,
  keptCents,
  jobs,
}: NonNullable<OwnerInsights["firstJobs"]>) {
  if (chargedCents <= 0 || keptCents < 0 || jobs.some((job) => job.keptUnknown)) return null;
  // Of the whole dollars on the card, so the three lines add up: $200, $89, $111.
  const toTechs = wholeDollars(chargedCents) - wholeDollars(keptCents);
  return {
    charged: chargedCents,
    kept: keptCents,
    rows: [
      { id: "paid", label: t("insights.customersPaid"), value: money(chargedCents) },
      { id: "techs", label: t("insights.payAndParts"), value: money(toTechs) },
      { id: "kept", label: t("insights.youKept"), value: money(keptCents) },
    ],
  };
}

// ---- Links ----

/** `/insights/techs/<id>`, on the same month. */
export const techHref = (techId: string, month: string) =>
  `/insights/techs/${techId}?month=${month}`;

/** The row's link to its jobs. Jobs can't open one tech's row, so those stay plain. */
const drill = (insights: OwnerInsights, one: Omit<JobsDrill, "month">, name: string) =>
  insights.tech
    ? {}
    : {
        href: jobsDrillHref({ month: insights.month, ...one }),
        name: t("ui.drill.open", { name, month: drillMonthName(insights.month) }),
      };

// ---- The month ----

/** "December 1 to 22". */
export const daysLine = ({ month, throughDay }: OwnerInsights) =>
  t(throughDay === 1 ? "insights.firstDay" : "insights.days", {
    month: monthName(month, "monthOnly"),
    day: throughDay,
  });

/**
 * "35% share, only jobs for Bright Home"; what is not known is left out. An owner's jobs have no split
 * (B690). `isOwner` undefined: not known yet, so no percent, as it may be a wrong one.
 */
export function techLine(
  insights: OwnerInsights,
  business: string | null,
  isOwner: boolean | undefined,
) {
  if (isOwner) {
    return business === null
      ? t("insights.techNoSplit")
      : t("insights.techNoSplitHere", { business });
  }
  const share = isOwner === undefined ? null : (insights.tech?.techPercent ?? null);
  if (business === null) return share === null ? null : t("insights.techShare", { share });
  return share === null
    ? t("insights.techOnlyHere", { business })
    : t("insights.techShareHere", { share, business });
}

/** The first card: the money kept, what it should be by the month's end, and its line by day. */
export function keptCard(insights: OwnerInsights) {
  const card = words.keptCard(insights);
  const chart: RunningChartProps = { ...card.chart, dayLabel: t("insights.dayLabel") };
  return { ...card, chart };
}

const SCALE_STEPS = 3;
const ROUND_STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
const shortDollars = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Round amounts from $0 to just over the highest: $0, $8K, $16K, $24K. */
export function moneyScale(highestCents: number): number[] {
  if (highestCents <= 0) return [0];
  const least = highestCents / SCALE_STEPS;
  const power = 10 ** Math.floor(Math.log10(least));
  const step = power * (ROUND_STEPS.find((round) => round * power >= least) ?? 10);
  return Array.from({ length: SCALE_STEPS + 1 }, (_, index) => index * step);
}

/** Where the money went: six months over a scale of dollars; a column opens its month's jobs. */
export function moneyWent(insights: OwnerInsights) {
  const { title } = insights.whereMoneyWent;
  const name = techOf(insights);
  const { highest, ...went } = words.moneyWent(
    insights,
    name === null ? undefined : t("insights.techPayOf", { name }),
    (most) => moneyScale(most).at(-1) ?? 0,
  );
  const size = insightSizes([moneyScale(highest).at(-1) ?? 0]);
  return {
    ...went,
    ...(name !== null && {
      head: head(
        t("insights.whereWentTech", { name }),
        insights.keptUnknownJobs
          ? null
          : title.kind === "nothing_kept"
            ? t("insights.nothingKept")
            : t("insights.keepOfHundredTech", {
                name,
                amount: money(Math.round(title.keptBasisPoints / 100) * 100),
              }),
      ),
    }),
    scale: moneyScale(highest).map((cents) => ({
      label: shortDollars.format(cents / 100),
      size: size(cents),
    })),
    columns: went.columns.map(
      (column): ColumnChartColumn => ({
        ...column,
        label: monthLabel(insights, column.id, "short"),
        ...(name === null && {
          href: jobsDrillHref({ month: column.id }),
          name: t("ui.drill.openMonth", { month: drillMonthName(column.id) }),
        }),
      }),
    ),
  };
}

const BARS = [
  { kind: "money", of: (one: InsightNumbers) => one.chargedCents },
  { kind: "count", of: (one: InsightNumbers) => one.jobsDone },
  { kind: "money", of: (one: InsightNumbers) => one.averageCents },
  { kind: "count", of: (one: InsightNumbers) => one.jobsCanceled },
] as const;
const AVERAGE = 2;

/** Charged, Jobs done, Average job and Canceled with six bars each; a tech's average is by the team's. */
export function numberItems(insights: OwnerInsights): StatStripItem[] {
  const { months } = insights.whereMoneyWent;
  const team = insights.nextToTechs?.team?.averageCents ?? null;
  return words.numberItems(insights).map(({ line, ...item }, index) => {
    const { kind, of } = BARS[index] as (typeof BARS)[number];
    const values = months.map((one) => of(one) ?? 0);
    const size = insightSizes(values);
    // One month beside empty ones shows no change.
    const drawn = values.filter((value) => value > 0).length > 1;
    const shown =
      insights.tech && index === AVERAGE
        ? team !== null && t("insights.forTheTeam", { amount: money(team) })
        : line;
    return {
      ...item,
      ...(shown && { line: shown }),
      ...(drawn && {
        bars: months.map((one) => ({
          size: size(of(one) ?? 0),
          title: t("insights.monthValue", {
            month: monthLabel(insights, one.month, "monthOnly"),
            value: showNumber(kind, of(one)),
          }),
          top: one.month === insights.month,
        })),
      }),
    };
  });
}

// ---- The cards ----

const BEST = { marked: true, markWords: t("insights.best") };

/** Job types of the whole business: jobs, kept with a bar, kept per job. */
export function jobTypesCard(insights: OwnerInsights) {
  const card = words.jobTypesCard(insights);
  return {
    head: card.head,
    columns: [t("insights.jobType"), t("insights.youKept"), t("insights.perJob")],
    rows: card.rows.map(
      ({ id, label, jobs, value, size, perJob, isBest }): RankTableRow => ({
        id,
        label,
        line: jobs,
        ...drill(insights, { jobType: id }, label),
        cells: [
          { text: value, size },
          { text: perJob, ...(isBest && BEST) },
        ],
      }),
    ),
  };
}

/** One tech's job types: rows with bars; only the one that kept the most is said. */
export function techJobTypes(insights: OwnerInsights) {
  const { title, rows } = insights.jobTypes;
  const card = words.jobTypesCard(insights);
  const says =
    title &&
    ("mostKeptId" in title
      ? t("insights.typeMostWithTech", {
          type: words.jobTypeName(rows, title.mostKeptId),
          name: techOf(insights) ?? "",
        })
      : nothingToName(title));
  return {
    head: head(t("insights.keptByType"), says),
    top: card.top,
    rows: card.rows.map(({ id, label, count, perJob, value, size }) => ({
      id,
      label,
      line: t("insights.jobsEach", { count, amount: perJob }),
      value,
      size,
    })),
  };
}

/** Your techs: a row opens the tech's page on the same month. */
export function techsCard(insights: OwnerInsights, me: string | null = null) {
  const { techs, month } = insights;
  const card = words.techsCard(insights, me);
  if (!techs || !card) return null;
  return {
    head: card.head,
    columns: [
      t("insights.tech"),
      t("insights.jobs"),
      t("insights.average"),
      t("insights.canceled"),
      t("insights.youKept"),
    ],
    rows: techs.rows.map((row, index): RankTableRow => {
      const name = card.rows[index]?.name ?? "";
      const best = (column: (typeof row.best)[number]) => row.best.includes(column) && BEST;
      return {
        id: row.techId ?? "none",
        label: name,
        line: t("insights.chargedAmount", { amount: money(row.chargedCents) }),
        ...(row.techId !== null && { avatar: name, href: techHref(row.techId, month) }),
        cells: [
          { text: showNumber("count", row.jobsDone), ...best("jobs") },
          { text: showNumber("money", row.averageCents), ...best("average") },
          { text: showNumber("count", row.jobsCanceled), ...best("canceled") },
          { text: card.rows[index]?.kept ?? "", ...best("kept") },
        ],
      };
    }),
  };
}

/** When customers need you: a day per row, an hour per column, and what the grid counts. */
export function busyCard(insights: OwnerInsights) {
  const { fromMonth, title } = insights.busyHours;
  const { hours, days, ...card } = words.busyCard(insights);
  const month = monthName(insights.month, "monthOnly");
  const months = t("insights.byStart", { from: monthName(fromMonth, "monthOnly"), to: month });
  return {
    head: card.head,
    note:
      title.kind === "busiest"
        ? `${months} ${t("insights.inThoseHours", {
            jobs: title.jobsInMonth,
            month,
            count: insights.numbers.jobsDone,
          })}`
        : months,
    columns: hours,
    rows: days,
  };
}

/** What got away, with the link to those jobs. */
export function gotAwayCard(insights: OwnerInsights) {
  const { month, gotAway } = insights;
  return {
    ...words.gotAwayCard(insights),
    see:
      gotAway.jobs === 0
        ? null
        : {
            href: jobsDrillHref({ month, gotAway: true }),
            label: t("insights.seeJobs", { count: gotAway.jobs }),
          },
  };
}

/** What you kept, by area; on a tech's page the title names them. */
export function areasCard(insights: OwnerInsights) {
  const { title } = insights.areas;
  const name = techOf(insights);
  const card = words.areasCard(insights);
  if (name === null || title?.kind !== "most_kept") return card;
  const says = t("insights.areaMostTech", { area: title.area, name });
  return { ...card, head: head(t("insights.keptByArea"), says) };
}

/** A row with its count of jobs beside the name. */
const countRow = (row: {
  id: string;
  label: string;
  count: number;
  jobs: string;
  value: string;
}) => ({
  id: row.id,
  label: row.label,
  line: showNumber("count", row.count),
  lineWords: row.jobs,
  value: row.value,
});

/** How they found you: jobs and what they charged, by lead source. */
export function leadSourcesCard(insights: OwnerInsights) {
  const card = words.leadSourcesCard(insights);
  return {
    ...card,
    rows: card.rows.map(
      ({ source, size, ...row }): BarListRow => ({
        ...countRow(row),
        size,
        ...(source && drill(insights, { source }, row.label)),
      }),
    ),
  };
}

/** How they paid: who holds the money, and a row per method. */
export function paymentsCard(insights: OwnerInsights) {
  const { paidToTechsCents, paidToBusinessCents } = insights.payments;
  const name = techOf(insights);
  const card = words.paymentsCard(insights);
  const amounts = { techs: money(paidToTechsCents), you: money(paidToBusinessCents) };
  return {
    ...card,
    ...(name !== null && {
      head: head(t("insights.whoWasPaid"), t("insights.paidToTech", { ...amounts, name })),
    }),
    rows: card.rows.map(
      ({ method, ...row }): BarListRow => ({
        ...countRow(row),
        ...(method && drill(insights, { payment: method }, row.label)),
      }),
    ),
  };
}

/** One tech's price per job type, next to what the others charge for it. */
export function sameJobCard(insights: OwnerInsights) {
  const same = insights.nextToTechs?.sameJob;
  const name = techOf(insights);
  if (!same || name === null) return null;
  const named = "jobTypeId" in same.title ? same.title.jobTypeId : null;
  return {
    head: head(
      t("insights.sameJob"),
      sameJobTitle(same.title, name, (id) => words.jobTypeName(same.rows, id)),
    ),
    columns: [t("insights.jobType"), t("insights.jobs"), name, t("insights.others")],
    rows: same.rows.map(
      (row): RankTableRow => ({
        id: row.jobTypeId,
        label: row.name,
        ...(row.isTooFew && { line: t("insights.tooFew") }),
        cells: [
          { text: showNumber("count", row.jobsDone) },
          { text: money(row.averageCents), marked: row.jobTypeId === named },
          { text: showNumber("money", row.othersAverageCents), quiet: true },
        ],
      }),
    ),
    note: t("insights.averagePrice", { month: monthName(insights.month, "monthOnly") }),
  };
}

function sameJobTitle(
  title: NonNullable<OwnerInsights["nextToTechs"]>["sameJob"]["title"],
  name: string,
  nameOf: (id: string) => string,
) {
  if (title.kind === "same_price") return t("insights.chargesSame", { name });
  if (title.kind === "not_enough_jobs" || title.kind === "no_jobs") return nothingToName(title);
  return t(title.kind === "charges_more" ? "insights.chargesMore" : "insights.chargesLess", {
    name,
    amount: money(title.differenceCents),
    type: nameOf(title.jobTypeId),
  });
}

/** The months one step from the shown one, inside the menu's; undefined where it ends. */
export function monthSteps(shown: string | null, choices: string[]) {
  const oldest = choices.at(-1);
  if (shown === null || oldest === undefined) return { earlier: undefined, later: undefined };
  return {
    earlier: shown > oldest ? monthChoices(shown)[1] : undefined,
    // A typed URL can be older than the menu: its next step is the menu's last month.
    later: shown < oldest ? oldest : choices[choices.indexOf(shown) - 1],
  };
}
