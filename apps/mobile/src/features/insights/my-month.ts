// A tech's My month (B462, design/v4/insights/phone-my-month.png): the reads, and what the page shows.
// The API decides the numbers; this asks, words and sizes them.
// Spec: agent-os/specs/2026-12-23-2125-phone-my-month
import {
  type BusinessActions,
  balanceBusinesses,
  DEFAULT_LOCALE,
  formatDate,
  getOwnMonth,
  listBalances,
  monthBounds,
  monthChoices,
  type OwnMonth,
  valueOrThrow,
} from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";
import { t } from "../../i18n";
import { compareBody, type EmployerMonth } from "./compare";
import {
  askOwn,
  dayOfMonth,
  dollars,
  exact,
  failedBody,
  fullDay,
  headOf,
  isRefused,
  letterWeekday,
  loadingBody,
  longDay,
  longMonth,
  type OwnAsk,
  ownPayKey,
  ownPayLife,
  payLine,
  type Read,
  refusedBody,
  refusedOf,
  shortDay,
  shortDollars,
  shortMonth,
  shortWeekday,
  sizeOf,
  staleLine,
} from "./own-pay";

/** My month's row in Look back: for a person with an employer. */
export function myMonthLookBack(businesses: BusinessActions) {
  if (balanceBusinesses(businesses).length === 0) return null;
  return {
    id: "my-month",
    title: t("myMonth.title"),
    line: t("myMonth.openLine"),
    icon: "calendar",
    href: "/my-month",
  } as const;
}

export interface Employer {
  id: string;
  /** Null while it is not read. */
  name: string | null;
}

/** The person's employers in the API's order; one it did not name comes last. */
export function employersOf(
  businesses: BusinessActions,
  named: readonly { id: string; name: string }[] | undefined,
): Employer[] {
  const ids = balanceBusinesses(businesses);
  const known = (named ?? []).filter(({ id }) => ids.includes(id));
  const others = ids.filter((id) => !known.some((one) => one.id === id));
  return [...known, ...others.map((id) => ({ id, name: null }))];
}

export const ownMonthOptions = (ask: OwnAsk & { month: string | null }) => {
  const { call, userId, businessId, month, canOpen, isFront } = ask;
  return queryOptions({
    queryKey: [...ownPayKey(userId), "month", businessId, month],
    enabled: canOpen && isFront,
    queryFn: () =>
      askOwn(
        (when) =>
          call(getOwnMonth, {
            query: when === null ? { businessId } : { businessId, month: when },
          }),
        month,
        "month",
      ),
    ...ownPayLife,
  });
};

/** Only the person's own row; null when they may not see it. */
export const ownBalanceOptions = (ask: OwnAsk) => {
  const { call, userId, businessId, canOpen, isFront } = ask;
  return queryOptions({
    queryKey: [...ownPayKey(userId), "balance", businessId],
    enabled: canOpen && isFront,
    queryFn: async (): Promise<{ cents: number | null }> => {
      const answer = await call(listBalances, { query: { businessId } });
      if (refusedOf(answer)) return { cents: null };
      const own = valueOrThrow(answer).balances.find(({ techId }) => techId === userId);
      return { cents: own?.balanceCents ?? 0 };
    },
    ...ownPayLife,
  });
};

export type MonthRead = Read<OwnMonth>;

export interface MyMonthInput {
  employers: readonly Employer[];
  /** An employer's id or "compare"; null: what opens first. */
  picked: string | null;
  /** The month asked; null is the running one. */
  month: string | null;
  /** The running month once it is known. */
  current: string | null;
  reads: Readonly<Record<string, MonthRead | undefined>>;
  /** In cents, below 0 the person owes; null or none: not read. */
  balances: Readonly<Record<string, number | null>>;
  /** Why a balance's last read failed; null or none: it did not. */
  balanceErrors: Readonly<Record<string, string | null>>;
  settleUpOn: Readonly<Record<string, string | null>>;
}

const lastDay = (month: string): number =>
  new Date(Date.parse(monthBounds(month, "UTC").to) - 1).getUTCDate();

const earnedTopic = (month: string, isRunning: boolean) =>
  isRunning ? t("myMonth.earnedNow") : t("myMonth.earnedIn", { month: longMonth(month) });

/** What booked jobs should add, and which have no price. */
function expectedLines({ expected, month }: OwnMonth): string[] {
  if (!expected) return [];
  const { earningsCents, jobsAdded, jobsWithoutPrice } = expected;
  const about = t("myMonth.expected", {
    count: jobsAdded,
    amount: dollars(earningsCents),
    day: longDay(dayOfMonth(month, lastDay(month))),
  });
  const noPrice = t(jobsAdded > 0 ? "myMonth.morePrice" : "myMonth.noPrice", {
    count: jobsWithoutPrice,
  });
  return [...(jobsAdded > 0 ? [about] : []), ...(jobsWithoutPrice > 0 ? [noPrice] : [])];
}

/** The running totals as lines on one scale. */
function earnedChart(data: OwnMonth) {
  const { month, before, throughDay, isRunning, expected, earningsByDay, numbers } = data;
  const hasBooked = (expected?.jobsAdded ?? 0) > 0;
  if (numbers.jobsDone === 0 && !before && !hasBooked) return null;
  const cents = Object.values(earningsByDay).flatMap((days) =>
    days.map(({ earningsCents }) => earningsCents),
  );
  // A loss takes the line below 0, so 0 is not always the bottom.
  const low = Math.min(0, ...cents);
  const high = Math.max(0, ...cents);
  const points = (days: OwnMonth["earningsByDay"]["month"], of: string) =>
    days.map(({ day, earningsCents }) => ({
      day,
      size: high > low ? (earningsCents - low) / (high - low) : 0,
      title: t("myMonth.point", {
        day: longDay(dayOfMonth(of, day)),
        amount: dollars(earningsCents),
      }),
    }));
  const last = lastDay(month);
  return {
    days: last,
    lines: [
      {
        id: "month",
        label: longMonth(month),
        look: "solid" as const,
        points: points(earningsByDay.month, month),
      },
      ...(hasBooked
        ? [
            {
              id: "booked",
              label: t("myMonth.booked"),
              look: "dotted" as const,
              points: points(earningsByDay.booked, month),
            },
          ]
        : []),
      ...(before
        ? [
            {
              id: "before",
              label: longMonth(before.month),
              look: "thin" as const,
              points: points(earningsByDay.before, before.month),
            },
          ]
        : []),
    ],
    marks: [
      { day: 1, label: shortDay(dayOfMonth(month, 1)) },
      ...(isRunning ? [{ day: throughDay, label: t("myMonth.today"), strong: true }] : []),
      { day: last, label: shortDay(dayOfMonth(month, last)) },
    ],
  };
}

function earnedCard(data: OwnMonth) {
  const { month, isRunning, numbers } = data;
  const none = t(isRunning ? "myMonth.noJobsYet" : "myMonth.noJobs", { month: longMonth(month) });
  return {
    topic: earnedTopic(month, isRunning),
    title: dollars(numbers.earningsCents),
    lines: [...(numbers.jobsDone === 0 ? [none] : []), ...expectedLines(data)],
    chart: data.firstJobs ? null : earnedChart(data),
  };
}

function settleRow({ data, name, balanceCents, settleUpOn }: EmployerMonth) {
  if (!data.isRunning || !balanceCents) return null;
  const amount = exact(Math.abs(balanceCents));
  return {
    title:
      balanceCents < 0 ? t("myMonth.youOwe", { amount }) : t("myMonth.owesYou", { name, amount }),
    line: t("myMonth.settleWith", { name }),
    date: settleUpOn
      ? {
          weekday: shortWeekday(settleUpOn),
          day: String(Number(settleUpOn.slice(-2))),
          title: fullDay(settleUpOn),
        }
      : null,
    href: "/money" as const,
  };
}

/** A week that starts on a Sunday, for its letters. */
const SUNDAY_FIRST = ["01", "02", "03", "04", "05", "06", "07"].map((day) => `2023-01-${day}`);

function daysCard({ id, data }: EmployerMonth) {
  const { month, isRunning, throughDay, days } = data;
  const biggest = Math.max(0, ...days.rows.map(({ earningsCents }) => earningsCents));
  const cells = Array.from({ length: lastDay(month) }, (_, index) => {
    const day = index + 1;
    const date = dayOfMonth(month, day);
    const isToday = isRunning && day === throughDay;
    const name = isToday ? t("myMonth.dayToday", { day: fullDay(date) }) : fullDay(date);
    const row = days.rows.find((one) => one.day === day);
    if (!row) return { day, amount: null, title: name, size: 0, isToday, href: null };
    const worked = row.jobsDone > 0;
    return {
      day,
      amount: worked ? shortDollars(row.earningsCents) : null,
      title: worked
        ? t("myMonth.day", {
            day: name,
            amount: dollars(row.earningsCents),
            jobs: t("myMonth.jobs", { count: row.jobsDone }),
          })
        : t("myMonth.dayNoJobs", { day: name }),
      size: sizeOf(row.earningsCents, biggest),
      isToday,
      href: `/my-week?businessId=${id}&day=${date}` as const,
    };
  });
  const { bestDay } = days;
  return {
    ...headOf(
      t("myMonth.days"),
      bestDay === null ? null : t("myMonth.bestDay", { day: fullDay(dayOfMonth(month, bestDay)) }),
    ),
    top: bestDay,
    weekdays: SUNDAY_FIRST.map(letterWeekday),
    startsOn: new Date(`${month}-01T00:00:00Z`).getUTCDay(),
    cells,
  };
}

function numbersStrip({ numbers, before, isRunning }: OwnMonth) {
  const { jobsDone, jobsCanceled, daysWorked } = numbers;
  if (jobsDone + jobsCanceled === 0) return null;
  /** "$69 by Nov 22" while the month runs, "$69 in Nov" once it is over. */
  const against = (cents: number | null | undefined) => {
    if (!before || cents === null || cents === undefined) return {};
    const amount = dollars(cents);
    return {
      line: isRunning
        ? t("myMonth.beforeBy", {
            amount,
            day: shortDay(dayOfMonth(before.month, before.throughDay)),
          })
        : t("myMonth.beforeIn", { amount, month: shortMonth(before.month) }),
    };
  };
  const average = (key: "averageEarningsCents" | "earningsPerDayCents", label: string) => {
    const cents = numbers[key];
    return cents === null
      ? []
      : [{ label, value: dollars(cents), ...against(before?.numbers[key]) }];
  };
  return [
    {
      label: t("myMonth.jobsDone"),
      value: String(jobsDone),
      ...(daysWorked > 0 && { line: t("myMonth.onDays", { count: daysWorked }) }),
    },
    ...average("averageEarningsCents", t("myMonth.perJob")),
    ...average("earningsPerDayCents", t("myMonth.perDay")),
    {
      label: t("myMonth.canceled"),
      value: String(jobsCanceled),
      line: t("myMonth.ofJobs", { count: jobsDone + jobsCanceled }),
    },
  ];
}

function jobTypesCard({ jobTypes: { title, rows } }: OwnMonth) {
  if (rows.length === 0) return null;
  const best = title?.kind === "pays_best" ? title : null;
  const type = rows.find(({ jobTypeId }) => jobTypeId === best?.jobTypeId)?.name;
  const biggest = Math.max(...rows.map(({ averageEarningsCents }) => averageEarningsCents));
  return {
    ...headOf(
      t("myMonth.types"),
      best && type
        ? t("myMonth.bestType", { type, amount: dollars(best.averageEarningsCents) })
        : null,
    ),
    top: best?.jobTypeId ?? null,
    rows: rows.map((row) => ({
      id: row.jobTypeId,
      label: row.name,
      value: t("myMonth.aJob", { amount: dollars(row.averageEarningsCents) }),
      line: t(row.isTooFew ? "myMonth.typeLineFew" : "myMonth.typeLine", {
        jobs: t("myMonth.jobs", { count: row.jobsDone }),
        amount: dollars(row.earningsCents),
      }),
      size: sizeOf(row.averageEarningsCents, biggest),
      isGray: row.isTooFew,
    })),
  };
}

function monthsCard({ months, bestMonth, month: shown, isRunning }: OwnMonth) {
  const biggest = Math.max(...months.map(({ earningsCents }) => earningsCents));
  const isNow = isRunning && bestMonth === shown;
  return {
    ...headOf(
      t("myMonth.months"),
      bestMonth
        ? t(isNow ? "myMonth.bestMonthNow" : "myMonth.bestMonth", { month: longMonth(bestMonth) })
        : null,
    ),
    columns: months.map(({ month, earningsCents }) => {
      const top = month === bestMonth;
      const amount = dollars(earningsCents);
      return {
        id: month,
        label: shortMonth(month),
        title: t("myMonth.point", { day: longMonth(month), amount }),
        top,
        ...(top && { value: amount }),
        bars: [
          {
            id: month,
            tone: top ? ("solid" as const) : ("gray" as const),
            size: sizeOf(earningsCents, biggest),
          },
        ],
      };
    }),
  };
}

function firstJobsCard({ firstJobs, timeZone }: OwnMonth) {
  if (!firstJobs) return null;
  return {
    title: t("myMonth.firstJobs"),
    note: t("myMonth.firstJobsLeft", { count: firstJobs.jobsToGo }),
    rows: firstJobs.jobs.map((job) => ({
      id: job.jobId,
      title: job.jobTypeName,
      line: t("myMonth.point", {
        day: formatDate(job.closedAt, { locale: DEFAULT_LOCALE, timeZone, show: "monthDay" }),
        amount: payLine(job),
      }),
      amount: exact(job.earningsCents),
    })),
  };
}

function monthBody(employer: EmployerMonth, stale: string | null) {
  const { data } = employer;
  const firstJobs = firstJobsCard(data);
  const hasDays = !firstJobs && data.numbers.jobsDone > 0;
  return {
    kind: "month" as const,
    stale,
    earned: earnedCard(data),
    toSettle: settleRow(employer),
    days: hasDays ? daysCard(employer) : null,
    numbers: firstJobs ? null : numbersStrip(data),
    jobTypes: firstJobs ? null : jobTypesCard(data),
    months: firstJobs ? null : monthsCard(data),
    firstJobs,
  };
}

export type MonthBody = ReturnType<typeof monthBody>;

/** The month between its arrows: back stops 11 months before the running one. */
function monthSteps(shown: string | null, running: string | null) {
  const choices = running === null ? [] : monthChoices(running);
  const at = shown === null ? -1 : choices.indexOf(shown);
  return {
    label: shown === null ? t("myMonth.thisMonth") : longMonth(shown),
    previous: at < 0 ? null : (choices[at + 1] ?? null),
    next: at < 0 ? null : (choices[at - 1] ?? null),
  };
}

type Shown = Omit<EmployerMonth, "data"> & { read: MonthRead | undefined };

/** Why a To settle amount on the page is from before; null when none is. */
const oldBalance = (employers: readonly EmployerMonth[]): string | null =>
  employers.some(({ data }) => data.isRunning)
    ? (employers.find(({ balanceCents, balanceError }) => balanceCents && balanceError)
        ?.balanceError ?? null)
    : null;

function bodyOf(shown: readonly Shown[]) {
  const ready: EmployerMonth[] = [];
  let failed: string | null = null;
  for (const { read, ...employer } of shown) {
    const data = read?.data;
    if (data && !isRefused(data)) ready.push({ ...employer, data });
    if (read?.errorCode) failed = read.errorCode;
  }
  const [first] = ready;
  if (shown.length === 0) return refusedBody();
  // Compare waits for every employer, in one month: half a comparison misleads.
  const isWhole = ready.length === shown.length;
  if (!first || !isWhole) return failed === null ? loadingBody() : failedBody(failed);
  const stale = staleLine(failed ?? oldBalance(ready));
  if (ready.length === 1) return monthBody(first, stale);
  if (ready.some(({ data }) => data.month !== first.data.month)) return loadingBody();
  const isRunning = ready.every(({ data }) => data.isRunning);
  return compareBody(ready, {
    topic: earnedTopic(first.data.month, isRunning),
    stale,
  });
}

export function myMonthPage(input: MyMonthInput) {
  const { picked, month, current, reads, balances, balanceErrors, settleUpOn } = input;
  const employers: Shown[] = input.employers.flatMap(({ id, name }, index) => {
    const read = reads[id];
    // Refused there: nothing of that employer stays, also not its name.
    if (isRefused(read?.data)) return [];
    return [
      {
        id,
        name: name ?? t("money.businessNumber", { number: index + 1 }),
        read,
        balanceCents: balances[id] ?? null,
        balanceError: balanceErrors[id] ?? null,
        settleUpOn: settleUpOn[id] ?? null,
      },
    ];
  });
  const one = employers.length === 1 ? employers[0] : employers.find(({ id }) => id === picked);
  const shown = one ? [one] : employers;
  // The earlier one first, as Compare asks (monthToAsk).
  const months = shown
    .flatMap(({ read }) => (read?.data && !isRefused(read.data) ? [read.data] : []))
    .sort((a, b) => a.month.localeCompare(b.month));
  const [answered] = months;
  // Any employer's: the same month can be over at one and still run at another.
  const running = months.find(({ isRunning }) => isRunning)?.month ?? current;
  return {
    chips:
      employers.length < 2
        ? []
        : [
            { id: "compare", label: t("myMonth.compare"), on: !one },
            ...employers.map(({ id, name }) => ({ id, label: name, on: id === one?.id })),
          ],
    month: monthSteps(answered?.month ?? month, running),
    /** To hand back as `current` with the next month asked. */
    running,
    body: bodyOf(shown),
  };
}

export type MyMonthPage = ReturnType<typeof myMonthPage>;
