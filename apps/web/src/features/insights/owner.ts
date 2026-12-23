// The words and rows of Insights and one tech's page (B460). The API decides every number, order and
// title (`getOwnerInsights`); this picks the words by each title's `kind`, formats values and scales
// drawings. It never adds up, subtracts or averages a number it shows as a value; a sum here only sets
// how tall a drawing is (`moneyWent`'s scale).
// Spec: agent-os/specs/2026-12-23-0012-web-insights/shape.md
import {
  type InsightNumbers,
  type LeadSource,
  MIN_JOBS_FOR_CHARTS,
  monthChoices,
  type OwnerInsights,
} from "@jovi/shared";
import type {
  BarListRow,
  ColumnChartColumn,
  RankTableRow,
  RunningChartLine,
  RunningChartProps,
  StatStripItem,
} from "@jovi/ui/web";
import { personName, t } from "../../i18n";
import { drillMonthName, type JobsDrill, jobsDrillHref } from "../ui";
import { monthName, showNumber } from "./insights";

const LOCALE = "en-US";

/** Whole dollars, with a real minus below 0. */
export const money = (cents: number) =>
  cents < 0
    ? t("insights.minus", { amount: showNumber("money", -cents) })
    : showNumber("money", cents);

/** Whole percent, or dollars of a hundred, from basis points (5494 is 55). */
const percent = (basisPoints: number) => Math.round(basisPoints / 100);

const jobsWords = (count: number) => t("insights.jobsCount", { count });

/** A drawing's length, 0 to 1 against the highest; below 0 is empty. */
const sizeIn = (values: number[]) => {
  const highest = Math.max(0, ...values);
  return (value: number) => (highest > 0 ? Math.max(value, 0) / highest : 0);
};

/** "December so far" while the month runs, else "November". */
const monthLabel = (insights: OwnerInsights, month: string, form: "monthOnly" | "short") => {
  const name = monthName(month, form);
  return insights.isRunning && month === insights.month
    ? t("insights.soFar", { month: name })
    : name;
};

/** What a card says: its topic, and a title when there is something to say. */
export type CardHead = { topic: string; title: string };
const head = (topic: string, title: string | null): CardHead | { title: string } =>
  title === null ? { title: topic } : { topic, title };

type Nothing = { kind: "not_enough_jobs" } | { kind: "no_jobs" };
const nothingToName = ({ kind }: Nothing) =>
  t(kind === "no_jobs" ? "insights.noJobs" : "insights.notEnoughJobs");

/** The tech of the page, or null for the whole business. */
const techOf = (insights: OwnerInsights) => (insights.tech ? personName(insights.tech.name) : null);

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

const dayName = (month: string, day: number, form: "monthOnly" | "short" = "short") =>
  t("insights.dayOfMonth", { month: monthName(month, form), day });

const lastDay = (month: string) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();

/** "December 1 to 22, next to your months before it". */
export const daysLine = ({ month, throughDay }: OwnerInsights) =>
  t(throughDay === 1 ? "insights.firstDay" : "insights.days", {
    month: monthName(month, "monthOnly"),
    day: throughDay,
  });

/** "35% share, only jobs for Bright Home"; what is not known is left out. */
export function techLine(insights: OwnerInsights, business: string | null) {
  const share = insights.tech?.techPercent ?? null;
  if (business === null) return share === null ? null : t("insights.techShare", { share });
  return share === null
    ? t("insights.techOnlyHere", { business })
    : t("insights.techShareHere", { share, business });
}

export type KeptCard = {
  topic: string;
  title: string;
  line: string | null;
  chart: RunningChartProps;
};

/** The first card: the money kept, what it should be by the month's end, and its line by day. */
export function keptCard(insights: OwnerInsights): KeptCard {
  const { month, isRunning, throughDay, numbers, before, expected, keptByDay } = insights;
  const tech = techOf(insights);
  const monthWord = monthName(month, "monthOnly");
  const size = sizeIn(
    [keptByDay.month, keptByDay.booked, keptByDay.before].flat().map((point) => point.keptCents),
  );
  const line = (
    id: string,
    label: string,
    look: RunningChartLine["look"],
    points: { day: number; keptCents: number }[],
  ): RunningChartLine[] =>
    points.length === 0
      ? []
      : [
          {
            id,
            label,
            look,
            points: points.map(({ day, keptCents }) => ({
              day,
              size: size(keptCents),
              title: money(keptCents),
            })),
          },
        ];
  const days = lastDay(month);
  return {
    topic: keptTopic(tech, isRunning ? null : monthWord),
    title: money(numbers.keptCents),
    line: expected && expectedLine(expected, dayName(month, days, "monthOnly")),
    chart: {
      days,
      dayLabel: t("insights.dayLabel"),
      lines: [
        ...line("month", monthWord, "solid", keptByDay.month),
        ...line("booked", t("insights.booked"), "dotted", keptByDay.booked),
        ...(before
          ? line("before", monthName(before.month, "monthOnly"), "thin", keptByDay.before)
          : []),
      ],
      marks: [
        { day: 1, label: dayName(month, 1) },
        ...(isRunning ? [{ day: throughDay, label: t("insights.today"), strong: true }] : []),
        { day: days, label: dayName(month, days) },
      ],
    },
  };
}

function keptTopic(tech: string | null, month: string | null) {
  if (tech !== null) {
    return month === null
      ? t("insights.keptFromTech", { name: tech })
      : t("insights.keptFromTechIn", { name: tech, month });
  }
  return month === null ? t("insights.keptThisMonth") : t("insights.keptIn", { month });
}

/** "About $11,755 by December 31, with the 11 jobs already booked", and the jobs left out. */
function expectedLine(expected: NonNullable<OwnerInsights["expected"]>, day: string) {
  const { keptCents, jobsAdded, jobsWithoutPrice } = expected;
  const lines = [
    ...(jobsAdded > 0
      ? [t("insights.expected", { amount: money(keptCents), day, count: jobsAdded })]
      : []),
    ...(jobsWithoutPrice > 0 ? [t("insights.notCounted", { count: jobsWithoutPrice })] : []),
  ];
  return lines.length > 0 ? lines.join(" ") : null;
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

/** Where the money went: six months, each charged amount in kept, techs' pay and parts. */
export function moneyWent(insights: OwnerInsights) {
  const { title, months } = insights.whereMoneyWent;
  const tech = techOf(insights);
  const pay = tech === null ? t("insights.techsPay") : t("insights.techPayOf", { name: tech });
  const scale = moneyScale(
    Math.max(
      ...months.map((one) =>
        // A loss draws no bar, so the rest can be higher than what was charged.
        [one.keptCents, one.techPayCents, one.partsCents]
          .map((cents) => Math.max(cents, 0))
          .reduce((sum, cents) => sum + cents, 0),
      ),
    ),
  );
  const highest = scale.at(-1) ?? 0;
  const size = (cents: number) => (highest > 0 ? Math.max(cents, 0) / highest : 0);
  return {
    head: head(
      tech === null ? t("insights.whereWent") : t("insights.whereWentTech", { name: tech }),
      wentTitle(title, tech),
    ),
    legend: [
      { label: t("insights.youKept"), tone: "solid" as const },
      { label: pay, tone: "striped" as const },
      { label: t("insights.parts"), tone: "gray" as const },
    ],
    scale: scale.map((cents) => ({ label: shortDollars.format(cents / 100), size: size(cents) })),
    columns: months.map((one): ColumnChartColumn => {
      const name = monthName(one.month, "monthOnly");
      const rows = [
        { label: t("insights.charged"), value: money(one.chargedCents) },
        { label: t("insights.youKept"), value: money(one.keptCents) },
        { label: pay, value: money(one.techPayCents) },
        { label: t("insights.parts"), value: money(one.partsCents) },
      ];
      return {
        id: one.month,
        label: monthLabel(insights, one.month, "short"),
        title: [name, ...rows.map(({ label, value }) => `${label} ${value}`)].join(" · "),
        tip: { title: name, rows },
        top: one.month === insights.month,
        parts: [
          { tone: "solid", size: size(one.keptCents) },
          { tone: "striped", size: size(one.techPayCents) },
          { tone: "gray", size: size(one.partsCents) },
        ],
        ...(tech === null && {
          href: jobsDrillHref({ month: one.month }),
          name: t("ui.drill.openMonth", { month: drillMonthName(one.month) }),
        }),
      };
    }),
  };
}

function wentTitle(title: OwnerInsights["whereMoneyWent"]["title"], tech: string | null) {
  if (title.kind === "nothing_kept") return t("insights.nothingKept");
  const amount = money(percent(title.keptBasisPoints) * 100);
  return tech === null
    ? t("insights.keepOfHundred", { amount })
    : t("insights.keepOfHundredTech", { amount, name: tech });
}

/** Charged, Jobs done, Average job and Canceled, each by the month before and with six bars. */
export function numberItems(insights: OwnerInsights): StatStripItem[] {
  const { numbers, before, isRunning, tech } = insights;
  const then = (value: string) =>
    before === null
      ? null
      : isRunning
        ? t("insights.byDay", { value, day: dayName(before.month, before.throughDay) })
        : t("insights.inMonth", { value, month: monthName(before.month, "monthOnly") });
  const rateNow = numbers.cancelRateBasisPoints;
  const rateThen = before?.numbers.cancelRateBasisPoints ?? null;
  const canceled = [
    ...(rateNow === null ? [] : [t("insights.ofJobs", { percent: percent(rateNow) })]),
    ...(rateThen === null ? [] : [then(`${percent(rateThen)}%`)]),
  ].join(", ");
  const team = insights.nextToTechs?.team?.averageCents ?? null;
  const averageBefore = before?.numbers.averageCents ?? null;
  const average = tech
    ? team !== null && t("insights.forTheTeam", { amount: money(team) })
    : averageBefore !== null && then(money(averageBefore));
  const item = (
    label: string,
    value: string,
    line: string | false | null,
    kind: "money" | "count",
    of: (month: InsightNumbers) => number | null,
  ): StatStripItem => {
    const { months } = insights.whereMoneyWent;
    const size = sizeIn(months.map((one) => of(one) ?? 0));
    return {
      label,
      value,
      ...(line && { line }),
      bars: months.map((one) => ({
        size: size(of(one) ?? 0),
        title: t("insights.monthValue", {
          month: monthLabel(insights, one.month, "monthOnly"),
          value: showNumber(kind, of(one)),
        }),
        top: one.month === insights.month,
      })),
    };
  };
  return [
    item(
      t("insights.charged"),
      money(numbers.chargedCents),
      before && then(money(before.numbers.chargedCents)),
      "money",
      (one) => one.chargedCents,
    ),
    item(
      t("insights.jobsDone"),
      showNumber("count", numbers.jobsDone),
      before && then(showNumber("count", before.numbers.jobsDone)),
      "count",
      (one) => one.jobsDone,
    ),
    item(
      t("insights.averageJob"),
      showNumber("money", numbers.averageCents),
      average,
      "money",
      (one) => one.averageCents,
    ),
    item(
      t("insights.canceled"),
      showNumber("count", numbers.jobsCanceled),
      canceled,
      "count",
      (one) => one.jobsCanceled,
    ),
  ];
}

// ---- The cards ----

const BEST = { marked: true, markWords: t("insights.best") };

/** Job types of the whole business: jobs, kept with a bar, kept per job. */
export function jobTypesCard(insights: OwnerInsights) {
  const { title, rows } = insights.jobTypes;
  const size = sizeIn(rows.map((row) => row.keptCents));
  return {
    head: head(t("insights.jobTypes"), title && jobTypesTitle(title, nameIn(rows))),
    columns: [t("insights.jobType"), t("insights.youKept"), t("insights.perJob")],
    rows: rows.map(
      (row): RankTableRow => ({
        id: row.jobTypeId,
        label: row.name,
        line: jobsWords(row.jobsDone),
        ...drill(insights, { jobType: row.jobTypeId }, row.name),
        cells: [
          { text: money(row.keptCents), size: size(row.keptCents) },
          { text: money(row.keptPerJobCents), ...(row.isBestPerJob && BEST) },
        ],
      }),
    ),
  };
}

const nameIn = (rows: { jobTypeId: string; name: string }[]) => (id: string) =>
  rows.find((row) => row.jobTypeId === id)?.name ?? t("ui.drill.jobType");

function jobTypesTitle(
  title: NonNullable<OwnerInsights["jobTypes"]["title"]>,
  nameOf: (id: string) => string,
) {
  if (title.kind === "most_kept") {
    return t("insights.typeMost", { name: nameOf(title.mostKeptId) });
  }
  if (title.kind === "most_kept_and_best_per_job") {
    return t("insights.typeMostAndBest", {
      name: nameOf(title.mostKeptId),
      best: nameOf(title.bestPerJobId),
      times: title.timesTenths / 10,
    });
  }
  return nothingToName(title);
}

/** One tech's job types: rows with bars; only the one that kept the most is said. */
export function techJobTypes(insights: OwnerInsights) {
  const { title, rows } = insights.jobTypes;
  const size = sizeIn(rows.map((row) => row.keptCents));
  const top = title && "mostKeptId" in title ? title.mostKeptId : null;
  const says =
    title &&
    ("mostKeptId" in title
      ? t("insights.typeMostWithTech", {
          type: nameIn(rows)(title.mostKeptId),
          name: techOf(insights) ?? "",
        })
      : nothingToName(title));
  return {
    head: head(t("insights.keptByType"), says),
    top,
    rows: rows.map((row) => ({
      id: row.jobTypeId,
      label: row.name,
      line: t("insights.jobsEach", { count: row.jobsDone, amount: money(row.keptPerJobCents) }),
      value: money(row.keptCents),
      size: size(row.keptCents),
    })),
  };
}

/** Your techs: a row opens the tech's page on the same month. */
export function techsCard(insights: OwnerInsights) {
  const { techs, month } = insights;
  if (!techs) return null;
  const nameOf = (id: string) => personName(techs.rows.find((row) => row.techId === id)?.name);
  return {
    head: head(t("insights.yourTechs"), techsTitle(techs.title, nameOf)),
    columns: [
      t("insights.tech"),
      t("insights.jobs"),
      t("insights.average"),
      t("insights.canceled"),
      t("insights.youKept"),
    ],
    rows: techs.rows.map((row): RankTableRow => {
      const name = row.techId === null ? t("insights.unassigned") : personName(row.name);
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
          { text: money(row.keptCents), ...best("kept") },
        ],
      };
    }),
  };
}

function techsTitle(
  title: NonNullable<OwnerInsights["techs"]>["title"],
  nameOf: (id: string) => string,
) {
  if (title.kind === "one_tech") return t("insights.oneTech", { name: nameOf(title.techId) });
  if (title.kind !== "most_charged") return nothingToName(title);
  const name = nameOf(title.techId);
  return title.techId === title.biggestAverageTechId
    ? t("insights.techMostBoth", { name })
    : t("insights.techMost", { name, other: nameOf(title.biggestAverageTechId) });
}

// Monday first; the API's weekday 0 is Sunday. The day starts at 6 AM, so the night comes last.
const WEEK = [1, 2, 3, 4, 5, 6, 0] as const;
const START_HOURS = [6, 8, 10, 12, 14, 16, 18, 20, 22, 0, 2, 4];
const BLOCK = 2;
const NOON = 12;
const DAY = 24;

const clock = (hour: number) => hour % NOON || NOON;
const half = (hour: number) => t(hour % DAY >= NOON ? "insights.pm" : "insights.am");
const hourName = (hour: number) => t("insights.hour", { hour: clock(hour), half: half(hour) });

/** "4 to 8 PM", or "8 PM to 12 AM" when the half of the day changes. */
export const hoursName = (from: number, to: number) =>
  half(from) === half(to)
    ? t("insights.hours", { from: clock(from), to: clock(to), half: half(to) })
    : t("insights.hoursAcross", { from: hourName(from), to: hourName(to) });

/** When customers need you: Monday to Sunday by two hours. */
export function busyCard(insights: OwnerInsights) {
  const { fromMonth, title, blocks } = insights.busyHours;
  const size = sizeIn(blocks.map((block) => block.jobs));
  const monthWord = monthName(insights.month, "monthOnly");
  const months = t("insights.byStart", { from: monthName(fromMonth, "monthOnly"), to: monthWord });
  const isBusiest = title.kind === "busiest";
  return {
    head: head(
      t("insights.whenNeeded"),
      isBusiest
        ? t("insights.busiest", {
            day: t(`insights.day.${title.weekday}` as "insights.day.0"),
            hours: hoursName(title.fromHour, title.toHour),
          })
        : nothingToName(title),
    ),
    note: isBusiest
      ? `${months} ${t("insights.inThoseHours", {
          jobs: title.jobsInMonth,
          month: monthWord,
          count: insights.numbers.jobsDone,
        })}`
      : months,
    columns: START_HOURS.map(hourName),
    rows: WEEK.map((weekday) => ({
      label: t(`insights.dayShort.${weekday}`),
      cells: START_HOURS.map((startHour) => {
        const jobs =
          blocks.find((one) => one.weekday === weekday && one.startHour === startHour)?.jobs ?? 0;
        return {
          size: size(jobs),
          title: t("insights.block", {
            day: t(`insights.day.${weekday}`),
            hours: hoursName(startHour, startHour + BLOCK),
            jobs: jobsWords(jobs),
          }),
        };
      }),
    })),
  };
}

/** What got away: canceled jobs by reason, with the price quoted, and the link to those jobs. */
export function gotAwayCard({ gotAway, month }: OwnerInsights) {
  const { jobs, quotedCents, jobsWithoutPrice, byReason } = gotAway;
  const topic = t("insights.gotAway");
  if (jobs === 0)
    return { head: head(topic, t("insights.nothingGotAway")), rows: [], note: null, see: null };
  const quoted = t("insights.quoted");
  return {
    head: head(
      topic,
      quotedCents > 0
        ? t("insights.canceledAbout", { count: jobs, amount: money(quotedCents) })
        : t("insights.canceledJobs", { count: jobs }),
    ),
    rows: byReason.map((row) => ({
      id: row.reason,
      label: t(`jobs.cancel.${row.reason}`),
      line: jobsWords(row.jobs),
      value: row.quotedCents > 0 ? money(row.quotedCents) : t("insights.noValue"),
    })),
    note:
      jobsWithoutPrice > 0
        ? `${quoted} ${t("insights.hadNoPrice", { count: jobsWithoutPrice })}`
        : quoted,
    see: {
      href: jobsDrillHref({ month, gotAway: true }),
      label: t("insights.seeJobs", { count: jobs }),
    },
  };
}

export type ListCard = {
  head: CardHead | { title: string };
  top: string | null;
  rows: BarListRow[];
};

const NONE = "none";
// An area is the owner's own word, so it could be "none" too.
const areaId = (area: string | null) => (area === null ? NONE : `area ${area}`);

/** What you kept, by area. */
export function areasCard(insights: OwnerInsights): ListCard {
  const { title, rows } = insights.areas;
  const tech = techOf(insights);
  const size = sizeIn(rows.map((row) => row.keptCents));
  const says =
    title &&
    (title.kind !== "most_kept"
      ? nothingToName(title)
      : tech === null
        ? t("insights.areaMost", { area: title.area, amount: money(title.keptCents) })
        : t("insights.areaMostTech", { area: title.area, name: tech }));
  return {
    head: head(t("insights.keptByArea"), says),
    top: title?.kind === "most_kept" ? areaId(title.area) : null,
    rows: rows.map((row) => ({
      id: areaId(row.area),
      label: row.area ?? t("insights.noArea"),
      line: t("insights.jobsEach", { count: row.jobsDone, amount: money(row.keptPerJobCents) }),
      value: money(row.keptCents),
      size: size(row.keptCents),
    })),
  };
}

const sourceName = (source: LeadSource) => t(`jobs.detail.source.${source}`);

/** How they found you: jobs and what they charged, by lead source. */
export function leadSourcesCard(insights: OwnerInsights): ListCard {
  const { title, rows } = insights.leadSources;
  const size = sizeIn(rows.map((row) => row.chargedCents));
  return {
    head: head(
      t("insights.foundYou"),
      title.kind === "most_jobs"
        ? t("insights.sourceMost", { source: sourceName(title.leadSource), count: title.jobs })
        : nothingToName(title),
    ),
    top: title.kind === "most_jobs" ? title.leadSource : null,
    rows: rows.map(({ leadSource, jobsDone, chargedCents }) => ({
      id: leadSource ?? NONE,
      label: leadSource ? sourceName(leadSource) : t("insights.notSet"),
      line: showNumber("count", jobsDone),
      lineWords: jobsWords(jobsDone),
      value: money(chargedCents),
      size: size(chargedCents),
      ...(leadSource && drill(insights, { source: leadSource }, sourceName(leadSource))),
    })),
  };
}

/** How they paid: who holds the money, and a row per method. */
export function paymentsCard(insights: OwnerInsights) {
  const { paidToTechsCents, paidToBusinessCents, rows } = insights.payments;
  const tech = techOf(insights);
  const amounts = { techs: money(paidToTechsCents), you: money(paidToBusinessCents) };
  const size = sizeIn([paidToTechsCents, paidToBusinessCents]);
  return {
    head:
      tech === null
        ? head(t("insights.howPaid"), t("insights.techsCollected", { amount: amounts.techs }))
        : head(t("insights.whoWasPaid"), t("insights.paidToTech", { ...amounts, name: tech })),
    parts: [
      {
        id: "you",
        label: t("insights.paidToYou"),
        value: amounts.you,
        size: size(paidToBusinessCents),
        tone: "solid" as const,
      },
      {
        id: "techs",
        label: t("insights.paidToTechs"),
        value: amounts.techs,
        size: size(paidToTechsCents),
        tone: "striped" as const,
      },
    ],
    rows: rows.map(({ method, jobsDone, chargedCents }): BarListRow => {
      const name = method ? t(`jobs.payment.${method}`) : t("insights.notSet");
      return {
        id: method ?? NONE,
        label: name,
        line: showNumber("count", jobsDone),
        lineWords: jobsWords(jobsDone),
        value: money(chargedCents),
        ...(method && drill(insights, { payment: method }, name)),
      };
    }),
  };
}

/** One tech's price per job type, next to what the others charge for it. */
export function sameJobCard(insights: OwnerInsights) {
  const same = insights.nextToTechs?.sameJob;
  const name = techOf(insights);
  if (!same || name === null) return null;
  const named = "jobTypeId" in same.title ? same.title.jobTypeId : null;
  return {
    head: head(t("insights.sameJob"), sameJobTitle(same.title, name, nameIn(same.rows))),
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

// ---- First jobs ----

type FirstJobs = NonNullable<OwnerInsights["firstJobs"]>;
const DAY_MS = 24 * 60 * 60 * 1000;
/** A weekday names one day only within the last six. */
const WEEKDAY_DAYS = 6;

/** "Monday" for the last days, then "Dec 9", in the business's zone. */
function closedDay(closedAt: string, timeZone: string, now: Date) {
  const at = new Date(closedAt);
  const isNear = now.getTime() - at.getTime() < WEEKDAY_DAYS * DAY_MS;
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    ...(isNear ? { weekday: "long" } : { month: "short", day: "numeric" }),
  }).format(at);
}

/** Fewer than 10 jobs ever: the jobs themselves (null before the first) and how many to go, no charts. */
export function firstJobsCards(first: FirstJobs, timeZone: string, now: Date) {
  const isNew = first.jobsDone === 0;
  const most = first.jobs.find((job) => job.jobId === first.mostKeptJobId);
  return {
    kept: {
      topic: t("insights.keptSoFar"),
      title: money(first.keptCents),
      line: isNew
        ? t("insights.lineToCome")
        : t("insights.jobsCharged", {
            count: first.jobsDone,
            amount: money(first.chargedCents),
          }),
    },
    jobs: isNew
      ? null
      : {
          head: head(
            t("insights.firstJobs"),
            most ? t("insights.jobKeptMost", { type: most.jobTypeName }) : null,
          ),
          rows: first.jobs.map((job): BarListRow => {
            const day = closedDay(job.closedAt, timeZone, now);
            return {
              id: job.jobId,
              label: job.jobTypeName,
              line: job.techId
                ? t("insights.techAndDay", { name: personName(job.techName), day })
                : day,
              value: money(job.keptCents),
            };
          }),
        },
    next: {
      topic: t("insights.comingUp"),
      title: isNew
        ? t("insights.allJobsToGo", { count: first.jobsToGo })
        : t("insights.jobsToGo", { count: first.jobsToGo }),
      done: first.jobsDone,
      of: MIN_JOBS_FOR_CHARTS,
      body: isNew
        ? t("insights.everyJobCounts")
        : t("insights.comingUpBody", { count: MIN_JOBS_FOR_CHARTS }),
    },
  };
}

/** No job done or canceled in the month; a new business shows its first jobs instead. */
export const hasNoJobs = ({ numbers, firstJobs }: OwnerInsights) =>
  firstJobs === null && numbers.jobsDone === 0 && numbers.jobsCanceled === 0;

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
