// Employers compared (B462, design/v4/insights/phone-my-month-employers.png): each one's month side by
// side, never a total of two. Spec: agent-os/specs/2026-12-23-2125-phone-my-month
import { MIN_JOBS_TO_NAME, type OwnMonth } from "@jovi/shared";
import { t } from "../../i18n";
import {
  dollars,
  exact,
  fullDay,
  headOf,
  longMonth,
  roundDollars,
  shortMonth,
  showDollars,
  sizeOf,
} from "./own-pay";

/** One employer's month and what is not settled there. */
export interface EmployerMonth {
  id: string;
  name: string;
  data: OwnMonth;
  /** Below 0 the person owes; null: not read. */
  balanceCents: number | null;
  /** Why the balance's last read failed: what is kept is from before. */
  balanceError: string | null;
  settleUpOn: string | null;
}

type Tone = "solid" | "light";
interface Swatch {
  label: string;
  tone: Tone;
}

/** The colors of the first and the second employer. */
const toneAt = (index: number): Tone => (index === 0 ? "solid" : "light");

/**
 * The month every employer is asked for; null is the running one. Employers in other time zones
 * can be in different months for a few hours: then the earlier one.
 */
export function monthToAsk(options: {
  picked: string | null;
  answers: readonly Pick<OwnMonth, "month">[];
}): string | null {
  const [first, ...others] = options.answers.map(({ month }) => month).sort();
  if (options.picked !== null || first === undefined) return options.picked;
  return others.some((month) => month !== first) ? first : null;
}

/** The one ahead of all the others and by how much; null when two are level. */
function ahead(values: readonly number[]): { index: number; by: number } | null {
  const [top = 0, next = 0] = [...values].sort((a, b) => b - a);
  return top > next ? { index: values.indexOf(top), by: top - next } : null;
}

/** "12 and 6", "12, 6 and 4". */
const listed = (counts: readonly number[]) =>
  t("compare.and", { list: counts.slice(0, -1).join(", "), last: counts.at(-1) ?? "" });

function earnedCard(employers: readonly EmployerMonth[], topic: string) {
  const numbers = employers.map(({ data }) => data.numbers);
  const work = ahead(numbers.map(({ jobsDone }) => jobsDone));
  // As the API's `isTooFew` for a job type.
  const isEnough = numbers.every(({ jobsDone }) => jobsDone >= MIN_JOBS_TO_NAME);
  // From the dollars that show, so the words match the numbers.
  const pay = isEnough
    ? ahead(numbers.map(({ averageEarningsCents }) => roundDollars(averageEarningsCents ?? 0)))
    : null;
  const nameAt = (index: number) => employers[index]?.name ?? "";
  const words = [
    work && t("compare.mostWork", { name: nameAt(work.index) }),
    pay && t("compare.paysMore", { name: nameAt(pay.index), amount: showDollars(pay.by) }),
  ].filter((half) => half !== null);
  const isStacked = employers.length > 2;
  return {
    ...headOf(topic, words.join(" ") || null),
    /** Each employer takes its own row. */
    isStacked,
    employers: employers.map(({ id, name, data }, index) => {
      const { earningsCents, jobsDone, averageEarningsCents } = data.numbers;
      return {
        id,
        name,
        /** The color it has in the chart they share; more than 2 have their own charts. */
        tone: isStacked ? null : toneAt(index),
        amount: dollars(earningsCents),
        lines: [
          t("myMonth.jobs", { count: jobsDone }),
          ...(averageEarningsCents === null
            ? []
            : [t("myMonth.aJob", { amount: dollars(averageEarningsCents) })]),
          t("compare.share", { percent: data.techPercent }),
        ],
      };
    }),
  };
}

/** Job types every employer has, matched by key: owners may rename them. */
function sameJobCard(employers: readonly EmployerMonth[]) {
  const [first, ...others] = employers.map(({ data }) => data.jobTypes.rows);
  const rows = (first ?? [])
    .flatMap((type) => {
      const types = [type];
      for (const theirs of others) {
        const same = theirs.find(({ key }) => key === type.key);
        if (!same) return [];
        types.push(same);
      }
      const jobs = types.map(({ jobsDone }) => jobsDone);
      const isTooFew = types.some((one) => one.isTooFew);
      const best = isTooFew
        ? null
        : ahead(types.map(({ averageEarningsCents }) => roundDollars(averageEarningsCents)));
      return [
        {
          id: type.key,
          label: type.name,
          line: isTooFew ? t("compare.tooFew") : t("myMonth.jobs", { count: listed(jobs) }),
          cells: types.map(({ averageEarningsCents }, index) => ({
            text: dollars(averageEarningsCents),
            ...(best?.index === index && { marked: true, markWords: t("compare.bestPay") }),
          })),
          best,
          most: jobs.reduce((sum, count) => sum + count, 0),
        },
      ];
    })
    .sort((a, b) => b.most - a.most);
  if (rows.length === 0) return null;
  const by = Math.max(...rows.map(({ best }) => best?.by ?? 0));
  const named = rows.find(({ best }) => best?.by === by);
  const title = named?.best
    ? t("compare.typePaysMore", {
        type: named.label,
        amount: showDollars(by),
        name: employers[named.best.index]?.name ?? "",
      })
    : null;
  return {
    ...headOf(t("compare.sameJob"), title),
    columns: [t("compare.jobType"), ...employers.map(({ name }) => name)],
    rows: rows.map(({ id, label, line, cells }) => ({ id, label, line, cells })),
  };
}

function settleCard(employers: readonly EmployerMonth[]) {
  // What is owed is today's, so it only stands beside the month that runs.
  if (!employers.some(({ data }) => data.isRunning)) return null;
  const rows = employers.flatMap(({ id, name, balanceCents, settleUpOn }) =>
    balanceCents
      ? [
          {
            id,
            title: t(balanceCents < 0 ? "compare.youOwe" : "compare.owesYou", { name }),
            line: settleUpOn && t("compare.settleOn", { day: fullDay(settleUpOn) }),
            amount: exact(Math.abs(balanceCents)),
            isOwed: balanceCents < 0,
          },
        ]
      : [],
  );
  if (rows.length === 0) return null;
  const owed = rows.filter(({ isOwed }) => isOwed).length;
  const title = rows.length === 2 && owed === 1 ? t("compare.settleBoth") : null;
  return { ...headOf(t("compare.settle"), title), rows };
}

function monthsCard(employers: readonly EmployerMonth[]) {
  const biggest = Math.max(
    ...employers.flatMap(({ data }) => data.months.map(({ earningsCents }) => earningsCents)),
  );
  const best = employers.flatMap(({ name, data }) =>
    data.bestMonth ? [t("compare.bestAt", { month: longMonth(data.bestMonth), name })] : [],
  );
  // Two on one scale; more would be too thin, so each gets its own, still on that scale.
  const groups = employers.length > 2 ? employers.map((one) => [one]) : [employers];
  return {
    ...headOf(
      t("myMonth.months"),
      best.length > 0
        ? t("compare.bestMonths", { count: best.length, list: best.join(", ") })
        : null,
    ),
    charts: groups.map((group) => ({
      id: group.map(({ id }) => id).join("/"),
      legend: group.map(({ name }, index): Swatch => ({ label: name, tone: toneAt(index) })),
      columns: (group[0]?.data.months ?? []).map(({ month }, at) => {
        const cents = group.map(({ data }) => data.months[at]?.earningsCents ?? 0);
        const top = Math.max(...cents);
        const amounts = group.map(({ name }, index) =>
          t("compare.monthAt", { name, amount: dollars(cents[index] ?? 0) }),
        );
        return {
          id: month,
          label: shortMonth(month),
          title: t("myMonth.point", { day: longMonth(month), amount: amounts.join(", ") }),
          top: false,
          ...(top > 0 && top === biggest && { value: dollars(top) }),
          bars: group.map(({ id }, index) => ({
            id,
            tone: toneAt(index),
            size: sizeOf(cents[index] ?? 0, biggest),
          })),
        };
      }),
    })),
  };
}

export function compareBody(
  employers: readonly EmployerMonth[],
  options: { topic: string; stale: string | null },
) {
  return {
    kind: "compare" as const,
    stale: options.stale,
    earned: earnedCard(employers, options.topic),
    sameJob: sameJobCard(employers),
    toSettle: settleCard(employers),
    months: monthsCard(employers),
  };
}

export type CompareBody = ReturnType<typeof compareBody>;
