// The words, rows and sizes of the owner's Insights that both apps show (B460, B461). The API decides every
// number, order and title (`getOwnerInsights`); this picks the words by each title's `kind`, formats values
// and sizes drawings. It never adds up, subtracts or averages a number it shows; a sum here only sets how
// tall a drawing is. Each app maps the rows to its own parts and adds its links. What only the web says
// stays there: the phone ships all of this package.
// Spec: agent-os/specs/2026-12-24-0143-phone-insights/shape.md

import { DEFAULT_LOCALE } from "../constants/locales";
import {
  BUSY_BLOCK_HOURS,
  DAY_HOURS,
  MIN_JOBS_FOR_CHARTS,
  type OwnerInsights,
} from "../contract/analytics";
import { firstNameOf } from "../first-name";
import { dateTimeFormat } from "../format/kept-formats";
import type { TextParams } from "../i18n/translator";
import type { OtherAmount } from "../other-amount";
import { lastDayOf, monthWord, runningChart } from "./running-chart";
import type { InsightTextKey } from "./texts";

type LeadSource = NonNullable<OwnerInsights["leadSources"]["rows"][number]["leadSource"]>;
type Method = NonNullable<OwnerInsights["payments"]["rows"][number]["method"]>;
type Reason = OwnerInsights["gotAway"]["byReason"][number]["reason"];
type FirstJobs = NonNullable<OwnerInsights["firstJobs"]>;

/** Each app's own translator, whole dollars and names. */
export interface OwnerInsightTools {
  t: (key: InsightTextKey, params?: TextParams) => string;
  money: (cents: number) => string;
  /** Null: the person was removed. */
  personName: (name: string | null) => string;
  sourceName: (source: LeadSource) => string;
  methodName: (method: Method) => string;
  reasonName: (reason: Reason) => string;
}

/** What a card says: its topic, and a title when there is something to say. */
export type InsightHead = { topic: string; title: string } | { topic?: undefined; title: string };
export const insightHead = (topic: string, title: string | null): InsightHead =>
  title === null ? { title: topic } : { topic, title };

/** A drawing's length, 0 to 1 against the highest; below 0 is empty. */
export const insightSizes = (values: readonly number[]) => {
  const highest = Math.max(0, ...values);
  return (value: number) => (highest > 0 ? Math.max(value, 0) / highest : 0);
};

/** No job done or canceled in the month; a new business shows its first jobs instead. */
export const hasNoJobs = ({ numbers, firstJobs }: OwnerInsights): boolean =>
  firstJobs === null && numbers.jobsDone === 0 && numbers.jobsCanceled === 0;

const NONE = "none";
// An area is the owner's own word, so it could be "none" too.
const areaId = (area: string | null) => (area === null ? NONE : `area ${area}`);

/** Whole percent, or dollars of a hundred, from basis points (5494 is 55). */
export const wholePercent = (basisPoints: number) => Math.round(basisPoints / 100);

// Monday first; the API's weekday 0 is Sunday. The day starts at 6 AM, so the night comes last.
const WEEK = [1, 2, 3, 4, 5, 6, 0] as const;
const DAY_START = 6;
const START_HOURS = Array.from(
  { length: DAY_HOURS / BUSY_BLOCK_HOURS },
  (_, block) => (DAY_START + block * BUSY_BLOCK_HOURS) % DAY_HOURS,
);
const NOON = 12;

const DAY_MS = 24 * 60 * 60 * 1000;
/** A weekday names one day only within the last six. */
const WEEKDAY_DAYS = 6;

/** "Monday" for the last days, then "Dec 9", in the business's zone. */
function closedDay(closedAt: string, timeZone: string, now: Date) {
  const at = new Date(closedAt);
  const isNear = now.getTime() - at.getTime() < WEEKDAY_DAYS * DAY_MS;
  return dateTimeFormat(DEFAULT_LOCALE, {
    timeZone,
    ...(isNear ? { weekday: "long" } : { month: "short", day: "numeric" }),
  }).format(at);
}

/** The words that every page of Insights needs. */
export const commonInsightWords = (t: OwnerInsightTools["t"]) => ({
  /** Null with too few jobs to compare: the card's rows say it all, under its topic. */
  nothingToName: ({ kind }: { kind: "not_enough_jobs" | "no_jobs" }) =>
    kind === "no_jobs" ? t("insights.noJobs") : null,
  dayName: (month: string, day: number, form: "long" | "short" = "short") =>
    t("insights.dayOfMonth", { month: monthWord(month, form), day }),
});

/** Money kept, where imported jobs whose file doesn't say it (`unknownJobs`) are left out. */
export const keptMoneyWords = ({ t, money }: Pick<OwnerInsightTools, "t" | "money">) => ({
  /** "Not known" where all of it is of such jobs: never a $0. */
  keptText: (cents: number, unknownJobs: number | undefined) =>
    unknownJobs && cents === 0 ? t("insights.notKnown") : money(cents),
  /** "6 jobs, 2 not known": the row's money is of the other 4. With none known its money says so. */
  rowJobs: (jobs: string, jobsDone: number, unknownJobs = 0) =>
    unknownJobs > 0 && unknownJobs < jobsDone
      ? t("insights.jobsNotKnown", { jobs, count: unknownJobs })
      : jobs,
  /** Says what is left out, so a part never looks like all of it. */
  unknownLine: (unknownJobs = 0) =>
    unknownJobs > 0 ? t("insights.keptUnknown", { count: unknownJobs }) : null,
});

export function ownerInsightWords(tools: OwnerInsightTools) {
  const { t, money, personName, sourceName, methodName, reasonName } = tools;
  const { nothingToName, dayName } = commonInsightWords(t);
  const { keptText, rowJobs, unknownLine } = keptMoneyWords(tools);

  const jobsWords = (count: number) => t("insights.jobsCount", { count });
  const orNone = (cents: number | null) => (cents === null ? t("insights.noValue") : money(cents));
  /** "$16,260 by Nov 22" while the month runs, "$20,800 in October" once it is over. */
  const beforeLine = (
    {
      before,
      isRunning,
    }: { before: { month: string; throughDay: number } | null; isRunning: boolean },
    value: string | null,
  ) =>
    before === null || value === null
      ? null
      : isRunning
        ? t("insights.byDay", { value, day: dayName(before.month, before.throughDay) })
        : t("insights.inMonth", { value, month: monthWord(before.month) });

  // ---- The month ----

  function keptTopic({ tech, month, isRunning }: OwnerInsights) {
    if (tech === null) {
      return isRunning
        ? t("insights.keptThisMonth")
        : t("insights.keptIn", { month: monthWord(month) });
    }
    return t(isRunning ? "insights.keptFromTech" : "insights.keptFromTechIn", {
      name: firstNameOf(tech.name) || personName(tech.name),
      month: monthWord(month),
    });
  }

  /** "About $11,755 by December 31, with the 11 jobs already booked", and the jobs left out. */
  function expectedLine({ expected, month }: OwnerInsights, cents = expected?.keptCents ?? 0) {
    if (!expected) return null;
    const { jobsAdded, jobsWithoutPrice } = expected;
    const day = dayName(month, lastDayOf(month), "long");
    const lines = [
      ...(jobsAdded > 0
        ? [t("insights.expected", { amount: money(cents), day, count: jobsAdded })]
        : []),
      ...(jobsWithoutPrice > 0 ? [t("insights.notCounted", { count: jobsWithoutPrice })] : []),
    ];
    return lines.length > 0 ? lines.join(". ") : null;
  }

  const keptLine = (insights: OwnerInsights, expectedCents?: number) =>
    [unknownLine(insights.keptUnknownJobs), expectedLine(insights, expectedCents)]
      .filter((one) => one !== null)
      .join(" ") || null;

  /** A press on the kept money shows it with the tax (B1004). None: no tax, one tech, or it is not known. */
  function keptWithTax(insights: OwnerInsights): { other?: OtherAmount } {
    const { numbers, keptWithTaxCents: withTax, keptUnknownJobs } = insights;
    const isSame = withTax == null || withTax === numbers.keptCents;
    if (isSame || keptText(numbers.keptCents, keptUnknownJobs) === t("insights.notKnown"))
      return {};
    return {
      other: {
        label: t("insights.withTax", { topic: keptTopic(insights) }),
        value: money(withTax),
        see: t("insights.seeWithTax"),
        back: t("insights.seeWithoutTax"),
        line: keptLine(insights, insights.expectedWithTaxCents ?? undefined),
      },
    };
  }

  /** The first card: the money kept, what it should be by the month's end, and its line by day. */
  const keptCard = (insights: OwnerInsights) => ({
    topic: keptTopic(insights),
    title: keptText(insights.numbers.keptCents, insights.keptUnknownJobs),
    ...keptWithTax(insights),
    line: keptLine(insights),
    chart: runningChart({
      month: insights.month,
      monthBefore: insights.before?.month ?? null,
      isRunning: insights.isRunning,
      throughDay: insights.throughDay,
      days: insights.keptByDay,
      centsOf: ({ keptCents }) => keptCents,
      pointTitle: money,
      words: { booked: t("insights.booked"), today: t("insights.today"), dayOfMonth: dayName },
    }),
  });

  /**
   * Where the money went: six months, each charged amount in kept, techs' pay and parts. `pay` names the
   * techs' part; `topOf` gives the amount at the top of the drawing from the highest column.
   */
  function moneyWent(
    { whereMoneyWent: { title, months }, month: shown, keptUnknownJobs }: OwnerInsights,
    pay = t("insights.techsPay"),
    topOf = (highest: number) => highest,
  ) {
    // A loss draws no bar, so the rest can be higher than what was charged.
    const highest = Math.max(
      ...months.map((one) =>
        [one.keptCents, one.techPayCents, one.partsCents].reduce(
          (sum, cents) => sum + Math.max(cents, 0),
          0,
        ),
      ),
    );
    const size = insightSizes([topOf(highest)]);
    return {
      head: insightHead(
        t("insights.whereWent"),
        // A share of only some jobs would be a wrong one.
        keptUnknownJobs
          ? null
          : title.kind === "nothing_kept"
            ? t("insights.nothingKept")
            : t("insights.keepOfHundred", {
                amount: money(wholePercent(title.keptBasisPoints) * 100),
              }),
      ),
      highest,
      legend: [
        { label: t("insights.youKept"), tone: "solid" as const },
        { label: pay, tone: "striped" as const },
        { label: t("insights.parts"), tone: "gray" as const },
      ],
      columns: months.map((one) => {
        const name = monthWord(one.month);
        // The parts always add up to the charge, but for imported jobs whose file doesn't say them.
        const unknown = one.chargedCents - one.keptCents - one.techPayCents - one.partsCents;
        const rows = [
          { label: t("insights.charged"), value: money(one.chargedCents) },
          { label: t("insights.youKept"), value: keptText(one.keptCents, unknown) },
          { label: pay, value: keptText(one.techPayCents, unknown) },
          { label: t("insights.parts"), value: money(one.partsCents) },
          ...(unknown === 0 ? [] : [{ label: t("insights.notKnown"), value: money(unknown) }]),
        ];
        return {
          id: one.month,
          label: monthWord(one.month, "short"),
          title: [name, ...rows.map(({ label, value }) => `${label} ${value}`)].join(", "),
          tip: { title: name, rows },
          top: one.month === shown,
          parts: [
            { tone: "solid" as const, size: size(one.keptCents) },
            { tone: "striped" as const, size: size(one.techPayCents) },
            { tone: "gray" as const, size: size(one.partsCents) },
          ],
        };
      }),
    };
  }

  /** Charged, Jobs done, Average job and Canceled, each by the month before. */
  function numberItems(insights: OwnerInsights) {
    const { numbers, before } = insights;
    const then = before?.numbers;
    const item = (label: string, value: string, line: string | null) => ({
      label,
      value,
      ...(line && { line }),
    });
    const rateNow = numbers.cancelRateBasisPoints;
    const rateThen = then?.cancelRateBasisPoints ?? null;
    const averageThen = then?.averageCents ?? null;
    return [
      item(
        t("insights.charged"),
        money(numbers.chargedCents),
        beforeLine(insights, then ? money(then.chargedCents) : null),
      ),
      item(
        t("insights.jobsDone"),
        String(numbers.jobsDone),
        beforeLine(insights, then ? String(then.jobsDone) : null),
      ),
      item(
        t("insights.averageJob"),
        orNone(numbers.averageCents),
        beforeLine(insights, averageThen === null ? null : money(averageThen)),
      ),
      item(
        t("insights.canceled"),
        String(numbers.jobsCanceled),
        [
          rateNow === null ? null : t("insights.ofJobs", { percent: wholePercent(rateNow) }),
          beforeLine(insights, rateThen === null ? null : `${wholePercent(rateThen)}%`),
        ]
          .filter((part) => part !== null)
          .join(", "),
      ),
    ];
  }

  // ---- The cards ----

  function jobTypesTitle({ title, rows }: OwnerInsights["jobTypes"]) {
    if (title === null) return null;
    if (title.kind === "not_enough_jobs" || title.kind === "no_jobs") return nothingToName(title);
    const nameOf = (id: string) => jobTypeName(rows, id);
    const name = nameOf(title.mostKeptId);
    return title.kind === "most_kept"
      ? t("insights.typeMost", { name })
      : t("insights.typeMostAndBest", {
          name,
          best: nameOf(title.bestPerJobId),
          times: title.timesTenths / 10,
        });
  }

  const jobTypeName = (rows: readonly { jobTypeId: string; name: string }[], id: string) =>
    rows.find((row) => row.jobTypeId === id)?.name ?? t("insights.jobType");

  /** Job types, most kept first: `top` is the one named for it. */
  function jobTypesCard({ jobTypes }: OwnerInsights) {
    const { title, rows } = jobTypes;
    const size = insightSizes(rows.map((row) => row.keptCents));
    return {
      head: insightHead(t("insights.jobTypes"), jobTypesTitle(jobTypes)),
      top: title && "mostKeptId" in title ? title.mostKeptId : null,
      rows: rows.map((row) => ({
        id: row.jobTypeId,
        label: row.name,
        count: row.jobsDone,
        jobs: rowJobs(jobsWords(row.jobsDone), row.jobsDone, row.keptUnknownJobs),
        value: keptText(row.keptCents, row.keptUnknownJobs),
        size: size(row.keptCents),
        perJob: keptText(row.keptPerJobCents, row.keptUnknownJobs),
        isBest: row.isBestPerJob,
      })),
    };
  }

  function techsTitle({ title, rows }: NonNullable<OwnerInsights["techs"]>, me: string | null) {
    const nameOf = (id: string) => personName(rows.find((row) => row.techId === id)?.name ?? null);
    if (title.kind === "one_tech")
      return title.techId === me
        ? t("insights.oneOwner")
        : t("insights.oneTech", { name: nameOf(title.techId) });
    if (title.kind !== "most_charged") return nothingToName(title);
    if (title.techId === me) return t("insights.ownMost");
    const name = nameOf(title.techId);
    if (title.biggestAverageTechId === me) return t("insights.techMostOnly", { name });
    // A tech with too few jobs is never named, but their bigger average is in the table right below.
    const averageOf = (row?: (typeof rows)[number]) => row?.averageCents ?? 0;
    const named = averageOf(rows.find((row) => row.techId === title.biggestAverageTechId));
    if (rows.some((row) => row.techId !== null && averageOf(row) > named)) {
      return t("insights.techMostOnly", { name });
    }
    return title.techId === title.biggestAverageTechId
      ? t("insights.techMostBoth", { name })
      : t("insights.techMost", { name, other: nameOf(title.biggestAverageTechId) });
  }

  const rowName = (
    { techId, name }: { techId: string | null; name: string | null },
    me: string | null,
  ): string => {
    if (techId === null) return t("insights.unassigned");
    return techId === me ? t("insights.ownedByYou") : personName(name);
  };

  /** `me`: an owner's own jobs are the business's, not a tech's (B964). `techId` null: the jobs closed with no tech. */
  function techsCard({ techs, keptUnknownJobs }: OwnerInsights, me: string | null = null) {
    if (!techs) return null;
    return {
      head: insightHead(t("insights.yourTechs"), techsTitle(techs, me)),
      rows: techs.rows.map((row) => ({
        techId: row.techId,
        name: rowName(row, me),
        jobsDone: row.jobsDone,
        average: row.averageCents === null ? null : money(row.averageCents),
        // Imported jobs have no tech here, so a tech's own $0 is known.
        kept: keptText(row.keptCents, row.techId === null ? keptUnknownJobs : 0),
      })),
    };
  }

  const clock = (hour: number) => hour % NOON || NOON;
  const half = (hour: number) => t(hour % DAY_HOURS >= NOON ? "insights.pm" : "insights.am");
  const hourName = (hour: number) => t("insights.hour", { hour: clock(hour), half: half(hour) });
  /** "4 to 8 PM", or "8 PM to 12 AM" when the half of the day changes. */
  const hoursName = (from: number, to: number) =>
    half(from) === half(to)
      ? t("insights.hours", { from: clock(from), to: clock(to), half: half(to) })
      : t("insights.hoursAcross", { from: hourName(from), to: hourName(to) });

  /** When customers need you: Monday to Sunday, each day by two hours. */
  function busyCard({ busyHours: { title, blocks } }: OwnerInsights) {
    const size = insightSizes(blocks.map((block) => block.jobs));
    return {
      head: insightHead(
        t("insights.whenNeeded"),
        title.kind === "busiest"
          ? t("insights.busiest", {
              day: t(`insights.day.${title.weekday}` as "insights.day.0"),
              hours: hoursName(title.fromHour, title.toHour),
            })
          : nothingToName(title),
      ),
      hours: START_HOURS.map(hourName),
      days: WEEK.map((weekday) => ({
        label: t(`insights.dayShort.${weekday}`),
        cells: START_HOURS.map((startHour) => {
          const jobs =
            blocks.find((one) => one.weekday === weekday && one.startHour === startHour)?.jobs ?? 0;
          return {
            size: size(jobs),
            title: t("insights.block", {
              day: t(`insights.day.${weekday}`),
              hours: hoursName(startHour, startHour + BUSY_BLOCK_HOURS),
              jobs: jobsWords(jobs),
            }),
          };
        }),
      })),
    };
  }

  /** What got away: canceled jobs by reason, with the price quoted. */
  function gotAwayCard({ gotAway }: OwnerInsights) {
    const { jobs, quotedCents, jobsWithoutPrice, byReason } = gotAway;
    const topic = t("insights.gotAway");
    if (jobs === 0) {
      return { head: insightHead(topic, t("insights.nothingGotAway")), rows: [], note: null };
    }
    const quoted = t("insights.quoted");
    return {
      head: insightHead(
        topic,
        quotedCents > 0
          ? t("insights.canceledAbout", { count: jobs, amount: money(quotedCents) })
          : t("insights.canceledJobs", { count: jobs }),
      ),
      rows: byReason.map((row) => ({
        id: row.reason,
        label: reasonName(row.reason),
        line: jobsWords(row.jobs),
        value: row.quotedCents > 0 ? money(row.quotedCents) : t("insights.noValue"),
      })),
      note:
        jobsWithoutPrice > 0
          ? `${quoted} ${t("insights.hadNoPrice", { count: jobsWithoutPrice })}`
          : quoted,
    };
  }

  /** What you kept, by area. */
  function areasCard({ areas: { title, rows } }: OwnerInsights) {
    const size = insightSizes(rows.map((row) => row.keptCents));
    const says =
      title &&
      (title.kind === "most_kept"
        ? t("insights.areaMost", { area: title.area, amount: money(title.keptCents) })
        : nothingToName(title));
    return {
      head: insightHead(t("insights.keptByArea"), says),
      top: title?.kind === "most_kept" ? areaId(title.area) : null,
      rows: rows.map((row) => ({
        id: areaId(row.area),
        label: row.area ?? t("insights.noArea"),
        line: rowJobs(
          row.keptUnknownJobs === row.jobsDone
            ? jobsWords(row.jobsDone)
            : t("insights.jobsEach", {
                count: row.jobsDone,
                amount: keptText(row.keptPerJobCents, row.keptUnknownJobs),
              }),
          row.jobsDone,
          row.keptUnknownJobs,
        ),
        value: keptText(row.keptCents, row.keptUnknownJobs),
        size: size(row.keptCents),
      })),
    };
  }

  /** How they found you: jobs and what they charged, by lead source; null: not set. */
  function leadSourcesCard({ leadSources: { title, rows } }: OwnerInsights) {
    const size = insightSizes(rows.map((row) => row.chargedCents));
    return {
      head: insightHead(
        t("insights.foundYou"),
        title.kind === "most_jobs"
          ? t("insights.sourceMost", { source: sourceName(title.leadSource), count: title.jobs })
          : nothingToName(title),
      ),
      top: title.kind === "most_jobs" ? title.leadSource : null,
      rows: rows.map(({ leadSource, jobsDone, chargedCents }) => ({
        source: leadSource,
        id: leadSource ?? NONE,
        label: leadSource ? sourceName(leadSource) : t("insights.notSet"),
        count: jobsDone,
        jobs: jobsWords(jobsDone),
        value: money(chargedCents),
        size: size(chargedCents),
      })),
    };
  }

  /** How they paid: who holds the money, and a row per method; null: not set. */
  function paymentsCard({ payments, numbers }: OwnerInsights) {
    const { paidToTechsCents, paidToBusinessCents, rows } = payments;
    // Only imported jobs: their file doesn't say who took the money.
    const isUnknown = rows.length === 0 && numbers.jobsDone > 0;
    const amount = (cents: number) => (isUnknown ? t("insights.noValue") : money(cents));
    const size = insightSizes([paidToTechsCents, paidToBusinessCents]);
    return {
      head: insightHead(
        t("insights.howPaid"),
        isUnknown
          ? t("insights.notKnown")
          : t("insights.techsCollected", { amount: amount(paidToTechsCents) }),
      ),
      parts: [
        {
          id: "you",
          label: t("insights.paidToYou"),
          value: amount(paidToBusinessCents),
          size: size(paidToBusinessCents),
          tone: "solid" as const,
        },
        {
          id: "techs",
          label: t("insights.paidToTechs"),
          value: amount(paidToTechsCents),
          size: size(paidToTechsCents),
          tone: "striped" as const,
        },
      ],
      rows: rows.map(({ method, jobsDone, chargedCents }) => ({
        method,
        id: method ?? NONE,
        label: method ? methodName(method) : t("insights.notSet"),
        count: jobsDone,
        jobs: jobsWords(jobsDone),
        value: money(chargedCents),
      })),
    };
  }

  /** "32 jobs, $7,135 charged". */
  const jobsCharged = ({ jobsDone, chargedCents }: { jobsDone: number; chargedCents: number }) =>
    t("insights.jobsCharged", { count: jobsDone, amount: money(chargedCents) });

  /** Fewer than 10 jobs ever: the jobs themselves (null before the first) and how many to go, no charts. */
  function firstJobsCards(first: FirstJobs, timeZone: string, now: Date, me: string | null = null) {
    const isNew = first.jobsDone === 0;
    const unknownJobs = first.jobs.filter((job) => job.keptUnknown).length;
    const most = first.jobs.find((job) => job.jobId === first.mostKeptJobId);
    return {
      kept: {
        topic: t("insights.keptSoFar"),
        title: keptText(first.keptCents, unknownJobs),
        line: isNew
          ? t("insights.lineToCome")
          : unknownJobs > 0
            ? t("insights.keptUnknown", { count: unknownJobs })
            : jobsCharged(first),
      },
      jobs: isNew
        ? null
        : {
            head: insightHead(
              t("insights.firstJobs"),
              most ? t("insights.jobKeptMost", { type: most.jobTypeName }) : null,
            ),
            rows: first.jobs.map((job) => {
              const day = closedDay(job.closedAt, timeZone, now);
              return {
                id: job.jobId,
                label: job.jobTypeName,
                line: job.techId
                  ? t("insights.techAndDay", {
                      name: rowName({ techId: job.techId, name: job.techName }, me),
                      day,
                    })
                  : day,
                value: job.keptUnknown ? t("insights.notKnown") : money(job.keptCents),
              };
            }),
          },
      next: {
        topic: t("insights.comingUp"),
        title: t(isNew ? "insights.allJobsToGo" : "insights.jobsToGo", { count: first.jobsToGo }),
        done: first.jobsDone,
        of: MIN_JOBS_FOR_CHARTS,
        body: isNew
          ? t("insights.everyJobCounts")
          : t("insights.comingUpBody", { count: MIN_JOBS_FOR_CHARTS }),
      },
    };
  }

  return {
    keptCard,
    moneyWent,
    numberItems,
    jobTypeName,
    jobTypesCard,
    nothingToName,
    dayName,
    beforeLine,
    techsCard,
    busyCard,
    gotAwayCard,
    areasCard,
    leadSourcesCard,
    paymentsCard,
    jobsCharged,
    firstJobsCards,
  };
}
