// The owner's Insights, one tech and its four parts (B461, design/v4/insights/phone-insights.png,
// phone-one-tech.png): the reads, and what each page shows. The API decides the numbers and titles;
// `ownerInsightWords` in `@jovi/shared` words and sizes them for both apps; this picks the cards.
// Spec: agent-os/specs/2026-12-24-0143-phone-insights
import {
  type BusinessActions,
  codeOf,
  getOwnerInsights,
  hasNoJobs,
  insightSizes,
  isRefused,
  isUuid,
  listMembers,
  monthChoices,
  type OwnerInsights,
  ownerInsightWords,
  refusedOf,
  valueOrThrow,
} from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";
import { personName, type TextKey, t } from "../../i18n";
import {
  askOwn,
  dayAmount,
  dayOfMonth,
  dollars,
  failedBody,
  headOf,
  loadingBody,
  longMonth,
  type OwnAsk,
  ownPayKey,
  ownPayLife,
  type Read,
  shortMonth,
  staleLine,
} from "./own-pay";

const words = ownerInsightWords({
  t,
  money: dollars,
  personName,
  sourceName: (source) => t(`newJob.source.${source}`),
  methodName: (method) => t(`close.method.${method}`),
  reasonName: (reason) => t(`insights.reason.${reason}`),
});

/** The month between its arrows: back stops 11 months before the running one. */
export function monthSteps(shown: string | null, running: string | null) {
  const choices = running === null ? [] : monthChoices(running);
  const at = shown === null ? -1 : choices.indexOf(shown);
  return {
    label: shown === null ? t("myMonth.thisMonth") : longMonth(shown),
    previous: at < 0 ? null : (choices[at + 1] ?? null),
    next: at < 0 ? null : (choices[at - 1] ?? null),
  };
}

// ---- Who sees it ----

export interface InsightsAccess {
  businessId: string;
  canAddJob: boolean;
  canCall: boolean;
  /** `customer.view`: names, phones and how many to call again. */
  canSeeCustomers: boolean;
}

/** The business Insights is about: the first by id where the person sees all of it, as on the web. */
export function insightsAccess(businesses: BusinessActions): InsightsAccess | null {
  const businessId = Object.keys(businesses)
    .sort()
    .find((id) => businesses[id]?.includes("analytics.view_all"));
  if (businessId === undefined) return null;
  const actions = businesses[businessId] ?? [];
  return {
    businessId,
    canAddJob: actions.includes("job.create"),
    canCall: actions.includes("team.manage"),
    canSeeCustomers: actions.includes("customer.view"),
  };
}

/** Insights' row in Look back (B381). */
export function insightsLookBack(businesses: BusinessActions) {
  if (insightsAccess(businesses) === null) return null;
  return {
    id: "insights",
    title: t("insights.title"),
    line: t("insights.openLine"),
    icon: "chart",
    href: "/insights",
  } as const;
}

// ---- The addresses ----

const PARTS = ["got-away", "areas", "sources", "payments"] as const;
export type InsightsPart = (typeof PARTS)[number];

/** A month of an address, or null when it is none. */
export const monthOrNull = (month: string | undefined): string | null =>
  month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : null;

/** The part an address names; null: show Insights, not an empty page. */
export function partOf(part: string, month: string | undefined): InsightsPart | null {
  if (month !== undefined && monthOrNull(month) === null) return null;
  return PARTS.find((one) => one === part) ?? null;
}

// ---- The reads ----

/** The numbers of one month; `techId` null: the whole business. */
export const ownerMonthOptions = (
  ask: OwnAsk & { month: string | null; techId: string | null },
) => {
  const { call, userId, businessId, month, techId, canOpen, isFront } = ask;
  return queryOptions({
    queryKey: [...ownPayKey(userId), "owner", businessId, techId, month],
    enabled: canOpen && isFront,
    queryFn: () =>
      askOwn(
        (when) =>
          call(getOwnerInsights, {
            query: {
              businessId,
              ...(when !== null && { month: when }),
              ...(techId !== null && { techId }),
            },
          }),
        month,
        "month",
      ),
    ...ownPayLife,
  });
};

/** One member of the team: one read says the phone for Call and if they are the owner. */
const techMemberOptions = (ask: OwnAsk & { techId: string }) => {
  const { call, userId, businessId, techId, canOpen, isFront } = ask;
  return queryOptions({
    queryKey: [...ownPayKey(userId), "member", businessId, techId],
    enabled: canOpen && isFront,
    /** `isOwner` undefined: the read was refused, so it is not known. */
    queryFn: async (): Promise<{ phone: string | null; isOwner?: boolean }> => {
      const answer = await call(listMembers, { query: { businessId } });
      if (refusedOf(answer)) return { phone: null };
      const member = valueOrThrow(answer).members.find(({ userId: id }) => id === techId);
      return { phone: member?.phone ?? null, isOwner: member?.roleKey === "owner" };
    },
    ...ownPayLife,
  });
};

/** The tech's phone for Call; null when they have none, it may not be seen or it is one's own (B882). */
export const techPhoneOptions = (ask: OwnAsk & { techId: string }) => ({
  ...techMemberOptions(ask),
  // A closed query still holds its last answer
  select: ({ phone }: { phone: string | null }) =>
    ask.canOpen && ask.techId !== ask.userId ? phone : null,
});

/** Is this tech an owner of the business (B690)? Their jobs have no split. */
export const techOwnerOptions = (ask: OwnAsk & { techId: string }) => ({
  ...techMemberOptions(ask),
  select: ({ isOwner }: { isOwner?: boolean }) => (ask.canOpen ? isOwner : undefined),
});

export type OwnerRead = Read<OwnerInsights>;

export const readOf = <T>(query: {
  data: Read<T>["data"];
  error: Error | null;
  isPending: boolean;
}): Read<T> => ({
  data: query.data,
  errorCode: query.error ? (codeOf(query.error) ?? "internal_error") : null,
  isPending: query.isPending,
});

const dataOf = ({ data }: OwnerRead) => (data === undefined || isRefused(data) ? null : data);

export const refused = () => ({ kind: "refused" as const, text: t("insights.refused") });

/** What shows while there is no number to show. */
export const waiting = ({ errorCode }: Pick<OwnerRead, "errorCode">) =>
  errorCode === null ? loadingBody() : failedBody(errorCode);

/** What the business kept in the running month, for More; null: not read, refused, or nothing yet. */
export function monthSoFar(read: OwnerRead): string | null {
  const data = dataOf(read);
  if (!data || hasNoJobs(data)) return null;
  return t("more.thisMonth", { amount: words.keptCard(data).title });
}

// ---- Insights ----

type Lines = ReturnType<typeof words.keptCard>["chart"];

/** A running chart whose points say their day too. */
export const sayDays = (chart: Lines, month: string, before: string | null): Lines => ({
  ...chart,
  lines: chart.lines.map((one) => {
    const of = one.id === "before" && before ? before : month;
    return {
      ...one,
      points: one.points.map((point) => ({
        ...point,
        title: dayAmount(dayOfMonth(of, point.day), point.title),
      })),
    };
  }),
});

/** The money kept and its line by day. */
function keptCard(data: OwnerInsights) {
  const { month, before, numbers } = data;
  const { chart, line, ...card } = words.keptCard(data);
  const none =
    numbers.jobsDone === 0 ? t("insights.noFinished", { month: longMonth(month) }) : null;
  const lines = [none, line].filter((one) => one !== null);
  return {
    ...card,
    line: lines.length > 0 ? lines.join("\n") : null,
    chart: sayDays(chart, month, before?.month ?? null),
  };
}

function wentCard(data: OwnerInsights) {
  const { head, legend, columns } = words.moneyWent(data);
  return {
    ...head,
    legend,
    columns: columns.map(({ id, label, title, top, parts }) => ({
      id,
      label,
      title,
      top,
      bars: parts.map((part) => ({ id: part.tone, ...part })),
    })),
  };
}

function jobTypesCard(data: OwnerInsights) {
  const { head, rows } = words.jobTypesCard(data);
  return {
    ...head,
    rows: rows.map(({ id, label, value, size, jobs, perJob, isBest }) => ({
      id,
      label,
      value,
      size,
      line: jobs,
      lineEnd: {
        text: t(isBest ? "insights.bestPerJob" : "insights.amountPerJob", { amount: perJob }),
        isBest,
      },
    })),
  };
}

function techsCard(data: OwnerInsights, me: string | null) {
  const card = words.techsCard(data, me);
  if (!card) return null;
  return {
    ...card.head,
    rows: card.rows.map(({ techId, name, jobsDone, average, kept }) => ({
      id: techId ?? "none",
      title: name,
      line:
        average === null
          ? t("insights.jobsCount", { count: jobsDone })
          : t("insights.jobsAverage", { count: jobsDone, amount: average }),
      amount: kept,
      avatar: techId === null ? null : name,
      href: techId === null ? null : (`/insights/techs/${techId}?month=${data.month}` as const),
    })),
  };
}

/** The days across and the hours down: a phone is taller than wide. */
function busyCard(data: OwnerInsights) {
  const { head, hours, days } = words.busyCard(data);
  return {
    ...head,
    columns: days.map(({ label }) => label.slice(0, 1)),
    rows: hours.map((label, index) => ({
      label,
      cells: days.flatMap(({ cells }) => cells[index] ?? []),
    })),
  };
}

const PART_TITLES: Record<InsightsPart, TextKey> = {
  "got-away": "insights.gotAway",
  areas: "insights.areas",
  sources: "insights.foundYou",
  payments: "insights.howPaid",
};

const partCards = {
  "got-away": words.gotAwayCard,
  areas: words.areasCard,
  sources: words.leadSourcesCard,
  payments: words.paymentsCard,
} satisfies Record<InsightsPart, (data: OwnerInsights) => unknown>;

/** The way to each part, with its page's title in one line. */
const partRows = (data: OwnerInsights) =>
  PARTS.map((part) => ({
    id: part,
    title: t(PART_TITLES[part]),
    line: partCards[part](data).head.title,
    href: `/insights/parts/${part}?month=${data.month}` as const,
  }));

function monthBody(data: OwnerInsights, stale: string | null, me: string | null) {
  const isEmpty = hasNoJobs(data);
  return {
    kind: "month" as const,
    isRunning: data.isRunning,
    stale,
    kept: keptCard(data),
    numbers: isEmpty ? null : words.numberItems(data),
    went: wentCard(data),
    jobTypes: isEmpty ? null : jobTypesCard(data),
    techs: isEmpty ? null : techsCard(data, me),
    busy: isEmpty ? null : busyCard(data),
    parts: isEmpty ? [] : partRows(data),
  };
}
export type OwnerMonthBody = ReturnType<typeof monthBody>;

interface FirstJobsInput {
  data: OwnerInsights;
  first: NonNullable<OwnerInsights["firstJobs"]>;
  stale: string | null;
  canAddJob: boolean;
  now: Date;
  me: string | null;
}

/** Fewer than 10 jobs ever: the jobs, and how many to go. */
function firstJobsBody({ data, first, stale, canAddJob, now, me }: FirstJobsInput) {
  const { kept, jobs, next } = words.firstJobsCards(first, data.timeZone, now, me);
  return {
    kind: "first" as const,
    stale,
    kept,
    jobs: jobs && { ...jobs.head, rows: jobs.rows },
    next,
    canAddJob,
  };
}
export type FirstJobsBody = ReturnType<typeof firstJobsBody>;

export interface InsightsInput {
  read: OwnerRead;
  /** The month asked; null is the running one. */
  month: string | null;
  /** The running month once it is known. */
  current: string | null;
  canOpen: boolean;
  canAddJob: boolean;
  now: Date;
  /** The signed-in person: their own jobs are the business's. */
  me?: string | null;
}

export function insightsPage({
  read,
  month,
  current,
  canOpen,
  canAddJob,
  now,
  me = null,
}: InsightsInput) {
  if (!canOpen || isRefused(read.data)) return { month: null, running: null, body: refused() };
  const data = dataOf(read);
  const running = data?.isRunning ? data.month : current;
  const steps = monthSteps(data?.month ?? month, running);
  if (!data) return { month: steps, running, body: waiting(read) };
  const stale = staleLine(read.errorCode);
  const first = data.firstJobs;
  // The first jobs are of all months, so no arrows.
  return first
    ? { month: null, running, body: firstJobsBody({ data, first, stale, canAddJob, now, me }) }
    : { month: steps, running, body: monthBody(data, stale, me) };
}

/** A row of the card with what to act on (money-to-act-on.ts, customers-back.ts). */
export interface ActOnRow {
  id: string;
  title: string;
  line?: string;
  /** The page it opens. */
  href?: `/insights/customers?month=${string}`;
  /** It couldn't be read: the words of the button that asks again. */
  retry?: string;
}

// ---- One of the four parts ----

function partBody(part: InsightsPart, data: OwnerInsights, stale: string | null) {
  const { head } = partCards[part](data);
  return {
    kind: "part" as const,
    stale,
    title: head.title,
    // The page's own title says it already.
    topic: head.topic === t(PART_TITLES[part]) ? undefined : head.topic,
    ...partList(part, data),
  };
}
export type PartBody = ReturnType<typeof partBody>;

/** A row per reason, area, source or method, and what stands over and under them. */
function partList(part: InsightsPart, data: OwnerInsights) {
  const countOf = (row: { count: number; jobs: string }) => ({
    text: String(row.count),
    words: row.jobs,
  });
  const none = { paid: null, note: null, top: null };
  if (part === "got-away") {
    const { rows, note } = words.gotAwayCard(data);
    return { ...none, rows, note };
  }
  if (part === "areas") {
    const { rows, top } = words.areasCard(data);
    return { ...none, rows, top };
  }
  if (part === "sources") {
    const { rows, top } = words.leadSourcesCard(data);
    return {
      ...none,
      rows: rows.map(({ id, label, value, size, ...row }) => ({
        id,
        label,
        count: countOf(row),
        value,
        size,
      })),
      top,
    };
  }
  const { parts, rows } = words.paymentsCard(data);
  return {
    ...none,
    paid: parts.map(({ id, label, value, size }) => ({ id, label, value, size })),
    rows: rows.map(({ id, label, value, ...row }) => ({ id, label, count: countOf(row), value })),
  };
}

export function partPage(input: {
  part: InsightsPart;
  read: OwnerRead;
  month: string | null;
  canOpen: boolean;
}) {
  const { part, read, month, canOpen } = input;
  const title = t(PART_TITLES[part]);
  if (!canOpen || isRefused(read.data)) return { title, month: null, body: refused() };
  const data = dataOf(read);
  const shown = data?.month ?? month;
  return {
    title,
    month: shown && longMonth(shown),
    body: data ? partBody(part, data, staleLine(read.errorCode)) : waiting(read),
  };
}

// ---- One tech ----

/** The longest bar leaves this much of its track, so a mark at the end is still on it. */
const BAR_ROOM = 0.9;

/** Jobs done, average job and canceled, each with the team's average as a mark on its bar. */
function teamCard({ numbers, nextToTechs }: OwnerInsights) {
  const team = nextToTechs?.team;
  if (!team) return null;
  const jobs = t(`insights.teamJobs.${team.jobs}`);
  const row = (
    id: string,
    label: string,
    [own, average]: [number, number],
    show: (value: number) => string,
  ) => {
    const size = insightSizes([own, average]);
    return {
      id,
      label,
      value: show(own),
      line: t("insights.teamAverage", { value: show(average) }),
      size: size(own) * BAR_ROOM,
      mark: size(average) * BAR_ROOM,
    };
  };
  const tenths = (value: number) => value / 10;
  return {
    ...headOf(
      t("insights.nextToTechs"),
      team.bill === null ? jobs : t(`insights.teamBill.${team.bill}`, { jobs }),
    ),
    rows: [
      row("jobs", t("insights.jobsDone"), [numbers.jobsDone, tenths(team.jobsDoneTenths)], String),
      ...(numbers.averageCents === null || team.averageCents === null
        ? []
        : [
            row(
              "average",
              t("insights.averageJob"),
              [numbers.averageCents, team.averageCents],
              dollars,
            ),
          ]),
      row(
        "canceled",
        t("insights.canceled"),
        [numbers.jobsCanceled, tenths(team.jobsCanceledTenths)],
        String,
      ),
    ],
  };
}

/** What was kept from the tech's jobs in each of six months; only the best one is blue. */
function monthsCard({ whereMoneyWent, month: shown, isRunning }: OwnerInsights, name: string) {
  const { months, bestMonth } = whereMoneyWent;
  const size = insightSizes(months.map(({ keptCents }) => keptCents));
  const isNow = isRunning && bestMonth === shown;
  return {
    ...headOf(
      t("insights.keptByMonth"),
      bestMonth &&
        t(isNow ? "insights.bestMonthNow" : "insights.bestMonth", {
          month: longMonth(bestMonth),
          name,
        }),
    ),
    columns: months.map(({ month, keptCents }) => {
      const top = month === bestMonth;
      const amount = dollars(keptCents);
      return {
        id: month,
        label: shortMonth(month),
        title: t("myMonth.point", { day: longMonth(month), amount }),
        top,
        ...(top && { value: amount }),
        bars: [
          { id: month, tone: top ? ("solid" as const) : ("gray" as const), size: size(keptCents) },
        ],
      };
    }),
  };
}

/** "Mostly Lockout and Car key"; none when the API names no type. */
function mostlyCard(data: OwnerInsights) {
  const [first, second] = data.jobTypes.mostDoneIds.map((id) =>
    words.jobTypeName(data.jobTypes.rows, id),
  );
  if (first === undefined) return null;
  const { top, rows } = words.jobTypesCard(data);
  return {
    topic: t("insights.jobTypes"),
    title:
      second === undefined
        ? t("insights.mostly", { type: first })
        : t("insights.mostlyTwo", { type: first, other: second }),
    top,
    rows: rows.map(({ id, label, count, jobs, value, size }) => ({
      id,
      label,
      count: { text: String(count), words: jobs },
      value,
      size,
    })),
  };
}

function techBody(data: OwnerInsights, name: string, stale: string | null) {
  const { numbers, month } = data;
  const { topic, title } = words.keptCard(data);
  return {
    kind: "month" as const,
    stale,
    kept: {
      topic,
      title,
      line:
        numbers.jobsDone === 0
          ? t("insights.noFinished", { month: longMonth(month) })
          : t("insights.toTech", {
              jobs: words.jobsCharged(numbers),
              amount: dollars(numbers.techPayCents),
              name,
            }),
    },
    team: teamCard(data),
    months: monthsCard(data, name),
    jobTypes: mostlyCard(data),
  };
}
export type TechBody = ReturnType<typeof techBody>;

/** What the page knows of the team. */
export interface TechTeam {
  /** `team.manage`; without it the team is not asked. */
  canRead: boolean;
  /** Undefined: still being read, or that read failed. */
  isOwner: boolean | undefined;
}

/** "December, 35% share"; the percent waits for the team, so an owner's never shows first (B690). */
function techLine(month: string, share: number | null, team: TechTeam | undefined): string {
  if (team?.canRead && team.isOwner) return t("insights.techMonthNoSplit", { month });
  const isUnknown = team?.canRead && team.isOwner === undefined;
  return share === null || isUnknown ? month : t("insights.techMonth", { month, share });
}

/** No tech of this business has this id. */
const missing = () => ({
  kind: "missing" as const,
  text: `${t("insights.techNotFound")}. ${t("insights.techNotFoundBody")}`,
});

export function techPage(input: {
  techId: string;
  read: OwnerRead;
  /** Of the address; the answer says which month it is. */
  month: string | null;
  canOpen: boolean;
  /** Null: there is none, or it may not be seen or read. */
  phone: string | null;
  team?: TechTeam;
}) {
  const { techId, read, canOpen, phone, team } = input;
  const nobody = { name: null, line: null, call: null };
  if (!canOpen) return { ...nobody, body: refused() };
  if (!isUuid(techId)) return { ...nobody, body: missing() };
  if (isRefused(read.data)) {
    return { ...nobody, body: read.data.refused === "not_found" ? missing() : refused() };
  }
  const data = dataOf(read);
  if (!data) return { ...nobody, body: waiting(read) };
  const name = personName(data.tech?.name ?? null);
  return {
    name,
    line: techLine(longMonth(data.month), data.tech?.techPercent ?? null, team),
    call: phone === null ? null : { label: t("insights.call"), url: `tel:${phone}` },
    body: techBody(data, name, staleLine(read.errorCode)),
  };
}
