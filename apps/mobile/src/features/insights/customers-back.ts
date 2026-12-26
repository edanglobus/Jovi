// Customers who come back on the phone (B465, design/v4/insights/phone-returning-customers.png and
// phone-call-again.png): the two reads, and what the row on Insights and both pages say. The API decides every
// number; `returningCustomerWords` in `@jovi/shared` words them for both apps.
// Spec: agent-os/specs/2026-12-26-1610-phone-customers-back
import {
  type CallAgain,
  COME_BACK_MONTHS,
  getReturningCustomers,
  insightHead,
  isRefused,
  listCallAgain,
  QUIET_MONTHS,
  type Refused,
  type ReturningCustomers,
  refusedOf,
  returningCustomerWords,
  unlessRefused,
  valueOrThrow,
} from "@jovi/shared";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { personName, t } from "../../i18n";
import { type ActOnRow, refused, sayDays, waiting } from "./insights";
import {
  askOwn,
  dollars,
  loadingBody,
  longMonth,
  type OwnAsk,
  ownPayKey,
  ownPayLife,
  type Read,
  staleLine,
} from "./own-pay";

const customerName = (name: string | null) => name ?? t("customers.noName");
const words = returningCustomerWords({ t, money: dollars, personName, customerName });

// ---- The reads ----

const returningKey = (userId: string, businessId: string) =>
  [...ownPayKey(userId), "returning", businessId] as const;
const callAgainKey = (userId: string, businessId: string) =>
  [...ownPayKey(userId), "callAgain", businessId] as const;

/** One month; null: the running one. */
export const returningOptions = (ask: OwnAsk & { month: string | null }) => {
  const { call, userId, businessId, month, canOpen, isFront } = ask;
  return queryOptions({
    queryKey: [...returningKey(userId, businessId), month],
    enabled: canOpen && isFront,
    queryFn: () =>
      askOwn(
        (when) =>
          call(getReturningCustomers, {
            query: { businessId, ...(when !== null && { month: when }) },
          }),
        month,
        "month",
      ),
    ...ownPayLife,
  });
};

/** No month in the key: the list is today's. */
export const callAgainOptions = (ask: OwnAsk) => {
  const { call, userId, businessId, canOpen, isFront } = ask;
  return queryOptions({
    queryKey: callAgainKey(userId, businessId),
    enabled: canOpen && isFront,
    queryFn: async () => {
      const answer = await call(listCallAgain, { query: { businessId } });
      return refusedOf(answer) ?? valueOrThrow(answer);
    },
    ...ownPayLife,
  });
};

type Numbers = ReturningCustomers | Refused;

/**
 * Insights or these numbers are refused: no name or phone stays in memory. The numbers become a refusal and
 * are not reset: a page that opened with Insights' answer would go back to it. One on its way is stopped first,
 * or its answer would bring them back.
 */
export async function dropCustomers(client: QueryClient, userId: string, businessId: string) {
  void client.resetQueries({ queryKey: callAgainKey(userId, businessId) });
  const held = {
    queryKey: returningKey(userId, businessId),
    predicate: ({ state }: { state: { data?: unknown } }) => !isRefused(state.data),
  };
  await client.cancelQueries(held);
  client.setQueriesData(held, { refused: "permission_denied" });
}

/**
 * The list is refused: the best customers leave every month held, as Insights keeps the numbers after the page
 * closes. A read that was on its way may have names from before, so it is stopped and asked again.
 */
export async function dropBestCustomers(client: QueryClient, userId: string, businessId: string) {
  const queryKey = returningKey(userId, businessId);
  const stopped = new Set(
    client
      .getQueryCache()
      .findAll({ queryKey, predicate: ({ state }) => state.fetchStatus !== "idle" })
      .map(({ queryHash }) => queryHash),
  );
  await client.cancelQueries({ queryKey });
  client.setQueriesData<Numbers>({ queryKey }, (held) =>
    !held || isRefused(held) ? held : { ...held, bestCustomers: null },
  );
  await client.refetchQueries({
    queryKey,
    type: "active",
    predicate: ({ queryHash }) => stopped.has(queryHash),
  });
}

// ---- The row on Insights ----

export interface ComeBackRow {
  row: ActOnRow;
  isLoading: boolean;
  /** The row is from before. */
  note: string | null;
}

/** Null: refused, so no row. */
export function comeBackRow(input: {
  read: Read<ReturningCustomers>;
  /** The page shows a month before the running one: its line would stand under "Today". */
  earlier: boolean;
  canSeeCustomers: boolean;
}): ComeBackRow | null {
  const { read, earlier, canSeeCustomers } = input;
  const { data, errorCode } = read;
  if (isRefused(data)) return null;
  const id = "comeBack";
  const title = t("insights.comeBack");
  if (!data) {
    const isLoading = errorCode === null;
    const row = isLoading
      ? { id, title, line: loadingBody().text }
      : { id, title: t("insights.comeBackError"), retry: t("myMonth.retry") };
    return { row, isLoading, note: null };
  }
  const canCall = canSeeCustomers && data.callAgain > 0;
  return {
    row: {
      id,
      title: canCall ? t("insights.customersToCall", { count: data.callAgain }) : title,
      ...(!earlier && { line: words.cameFromPast(data) }),
      href: `/insights/customers?month=${data.month}`,
    },
    isLoading: false,
    note: staleLine(errorCode),
  };
}

// ---- The page Customers who come back ----

/** Rows on the page before "See all". */
const SHORT_LIST = 3;

function numberItems({ numbers, comeBackRate }: ReturningCustomers) {
  const { firstJobs, cameBack, rateBasisPoints } = comeBackRate;
  const { averageCents } = numbers.cameBack;
  const newAverage = numbers.new.averageCents;
  return [
    {
      label: t("insights.averageJob"),
      value: averageCents === null ? t("insights.noValue") : dollars(averageCents),
      ...(newAverage !== null && { line: t("insights.forNew", { amount: dollars(newAverage) }) }),
    },
    {
      label: t("insights.backIn", { months: COME_BACK_MONTHS }),
      value: rateBasisPoints === null ? t("insights.noValue") : words.rateText(rateBasisPoints),
      ...(firstJobs > 0 && { line: t("insights.cameBackOf", { cameBack, count: firstJobs }) }),
    },
  ];
}

function shareCard(returning: ReturningCustomers) {
  const { head, legend, columns } = words.shareCard(returning);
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

const rateCard = ({ head, top, rows }: ReturnType<typeof words.comeBackTypesCard>) => ({
  ...head,
  top,
  rows: rows.map(({ line, ...row }) => ({ ...row, count: { text: line, words: line } })),
});

const callRows = ({ customers, timeZone }: CallAgain, now: Date) =>
  customers.map((one) => words.customerRow(one, timeZone, now));
export type CallRow = ReturnType<typeof callRows>[number];

/** The card's first rows; null: the person may not see customers. */
function callCard({ data, errorCode }: Read<CallAgain>, isEarlier: boolean, now: Date) {
  if (isRefused(data)) return null;
  const topic = words.callTopic(isEarlier);
  const none = { topic, rows: [], seeAll: null, note: null, retry: null };
  if (data) {
    return {
      ...none,
      ...words.callAgainHead(data, isEarlier),
      rows: callRows(data, now).slice(0, SHORT_LIST),
      seeAll: data.total > SHORT_LIST ? words.seeAll(data) : null,
    };
  }
  return errorCode === null
    ? { ...none, topic: undefined, title: topic, note: loadingBody().text }
    : { ...none, title: t("insights.callAgainError"), retry: t("myMonth.retry") };
}

function bestCard(returning: ReturningCustomers, now: Date) {
  const { bestCustomers, timeZone } = returning;
  if (!bestCustomers) return null;
  return {
    ...insightHead(t("insights.bestCustomers"), words.bestCustomersTitle(returning)),
    rows: bestCustomers.rows.map((row) => ({
      id: row.customerId,
      title: customerName(row.name),
      line: words.jobsLastIn(row, timeZone, now),
      amount: dollars(row.chargedCents),
    })),
  };
}

interface CustomersInput {
  numbers: Read<ReturningCustomers>;
  list: Read<CallAgain>;
  canOpen: boolean;
  canSeeCustomers: boolean;
  now: Date;
}

function customersBody(data: ReturningCustomers, input: CustomersInput) {
  const { numbers, list, canSeeCustomers, now } = input;
  const kept = words.keptFromPastCard(data);
  // Numbers held from before may have names that are refused by now, so they wait for the list's answer.
  const isAllowed = unlessRefused(list.data) !== undefined || list.errorCode !== null;
  return {
    kind: "customers" as const,
    stale:
      staleLine(numbers.errorCode) ?? (unlessRefused(list.data) ? staleLine(list.errorCode) : null),
    kept: { ...kept, chart: sayDays(kept.chart, data.month, data.before?.month ?? null) },
    numbers: numberItems(data),
    call: canSeeCustomers ? callCard(list, !data.isRunning, now) : null,
    share: shareCard(data),
    types: rateCard(words.comeBackTypesCard(data)),
    techs: rateCard(words.comeBackTechsCard(data)),
    best: canSeeCustomers && !isRefused(list.data) && isAllowed ? bestCard(data, now) : null,
  };
}
export type CustomersBody = ReturnType<typeof customersBody>;

export function customersPage(input: CustomersInput) {
  const { numbers, canOpen } = input;
  if (!canOpen || isRefused(numbers.data)) return { month: null, body: refused() };
  const { data } = numbers;
  if (!data) return { month: null, body: waiting(numbers) };
  // Fewer than 10 jobs ever: Insights has the first jobs.
  if (!data.hasCharts) return { month: null, body: { kind: "first" as const } };
  return {
    month: data.isRunning ? null : longMonth(data.month),
    body: customersBody(data, input),
  };
}

// ---- The page Call again ----

function listBody(data: CallAgain, stale: string | null, now: Date) {
  const { total, customers } = data;
  return {
    kind: "list" as const,
    stale,
    nobody: total === 0 ? words.callAgainHead(data, false).title : null,
    rows: callRows(data, now),
    limit:
      total > customers.length ? t("insights.firstOf", { count: customers.length, total }) : null,
  };
}
export type CallAgainBody = ReturnType<typeof listBody>;

export function callAgainPage(input: { read: Read<CallAgain>; canOpen: boolean; now: Date }) {
  const { read, canOpen, now } = input;
  const { data, errorCode } = read;
  const line = t("insights.callAgainLine", { months: QUIET_MONTHS });
  if (!canOpen || isRefused(data)) return { line: null, body: refused() };
  return { line, body: data ? listBody(data, staleLine(errorCode), now) : waiting(read) };
}
