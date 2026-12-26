// What only the web shows of customers who come back (B465): links, tables and the four numbers. The words
// and rules both apps share are `returningCustomerWords` in `@jovi/shared`. The API decides every number.
// Spec: agent-os/specs/2026-12-24-0730-web-customers-come-back/shape.md
import {
  type CallAgain,
  COME_BACK_MONTHS,
  insightHead,
  QUIET_MONTHS,
  type ReturningCustomers,
  returningCustomerWords,
} from "@jovi/shared";
import type { RankTableRow, StatStripItem } from "@jovi/ui/web";
import { personName, t } from "../../i18n";
import { monthName, showNumber } from "./insights";
import { beforeLine, money } from "./owner";

/** `/insights/customers`, on the same month. */
export const customersHref = (month: string) => `/insights/customers?month=${month}`;

const customerName = (name: string | null) => name ?? t("customers.noName");
const words = returningCustomerWords({ t, money, personName, customerName });
export const { shareCard, comeBackTypesCard } = words;

// ---- To call again ----

const CARD_NAMES = 3;
/** Rows on the page before "See all". */
export const SHORT_LIST = 5;

/** The list is as of today: `isEarlier`, the page shows a month before this one. */
export function callAgainCard(callAgain: CallAgain, isEarlier: boolean, now: Date) {
  const { customers, timeZone } = callAgain;
  return {
    head: words.callAgainHead(callAgain, isEarlier),
    rows: customers.map((one) => words.customerRow(one, timeZone, now)),
    seeAll: words.seeAll(callAgain),
  };
}

/** The card on Insights; no list: the person may not see customers. */
export function comeBackCard(
  returning: ReturningCustomers,
  callAgain: CallAgain | undefined,
  isEarlier: boolean,
  now: Date,
) {
  const rows = (callAgain?.customers ?? [])
    .slice(0, CARD_NAMES)
    .map((one) => words.customerRow(one, callAgain?.timeZone ?? returning.timeZone, now));
  return {
    head: insightHead(t("insights.comeBack"), words.cameFromPast(returning)),
    line: isEarlier && rows.length > 0 ? t("insights.toCallAgainToday") : null,
    rows,
    href: customersHref(returning.month),
  };
}

// ---- The page: numbers ----

/** The first card, with the words its table by day needs. */
export function keptFromPastCard(returning: ReturningCustomers) {
  const card = words.keptFromPastCard(returning);
  return { ...card, chart: { ...card.chart, dayLabel: t("insights.dayLabel") } };
}

/** The four numbers. */
export function customerNumberItems(returning: ReturningCustomers): StatStripItem[] {
  const { numbers, comeBackRate, callAgain, isRunning, before } = returning;
  const { firstJobs, cameBack, rateBasisPoints } = comeBackRate;
  const newAverage = numbers.new.averageCents;
  const item = (label: string, value: string, line: string | null) => ({
    label,
    value,
    ...(line !== null && { line }),
  });
  return [
    item(
      t("insights.jobsFromPast"),
      String(numbers.cameBack.jobsDone),
      beforeLine(returning, before && String(before.cameBack.jobsDone)),
    ),
    item(
      t("insights.theirAverage"),
      showNumber("money", numbers.cameBack.averageCents),
      newAverage === null ? null : t("insights.forNewCustomers", { amount: money(newAverage) }),
    ),
    item(
      t("insights.cameBackIn", { months: COME_BACK_MONTHS }),
      rateBasisPoints === null ? t("insights.noValue") : words.rateText(rateBasisPoints),
      firstJobs === 0 ? null : t("insights.ofFirstJobs", { cameBack, count: firstJobs }),
    ),
    item(
      words.callTopic(!isRunning),
      String(callAgain),
      t("insights.quietFor", { months: QUIET_MONTHS }),
    ),
  ];
}

// ---- The page: who and what ----

/** Your best customers; null: the person may not see customers. */
export function bestCustomersCard(returning: ReturningCustomers, now: Date) {
  const { bestCustomers, timeZone } = returning;
  if (!bestCustomers) return null;
  return {
    head: insightHead(t("insights.bestCustomers"), words.bestCustomersTitle(returning)),
    columns: [
      t("insights.customer"),
      t("insights.jobs"),
      t("insights.lastJob"),
      t("insights.charged"),
    ],
    rows: bestCustomers.rows.map(
      (row): RankTableRow => ({
        id: row.customerId,
        label: customerName(row.name),
        avatar: customerName(row.name),
        cells: [
          { text: showNumber("count", row.jobsDone) },
          { text: words.lastJobMonth(row.lastJobAt, timeZone, now), quiet: true },
          { text: money(row.chargedCents) },
        ],
      }),
    ),
  };
}

/** By tech on the first job; the note says which months both cards count. */
export function comeBackTechsCard(returning: ReturningCustomers) {
  const { fromMonth, toMonth } = returning.comeBackRate;
  return {
    ...words.comeBackTechsCard(returning),
    note: t("insights.rateMonths", {
      from: monthName(fromMonth, "monthOnly"),
      to: monthName(toMonth, "monthOnly"),
      months: COME_BACK_MONTHS,
    }),
  };
}
