// Jobs to settle (B670) in words. The API groups, counts and sums; this only words what it sent.
// Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle, design/v4/job-by-link/web-6-jobs-to-settle.png
import {
  businessClock,
  type Cents,
  DEFAULT_LOCALE,
  formatDate,
  formatDay,
  formatMoney,
  formatTime,
  isAllSettled,
  isLateToPay,
  type JobsToSettle,
  type JobToSettle,
  type SettleGroup,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import type { UnpaidJob } from "../jobs";

const money = (cents: number) => formatMoney(Math.abs(cents) as Cents);

/** "Rekey, 14 Main St". */
export const pair = (first: string, second: string) => t("money.toSettle.pair", { first, second });

/** What the words need besides the list. */
export type SettleWords = {
  now: Date;
  timeZone: string;
  /** Holds `customer.view`: a job with no customer is then an erased one. */
  canSeeCustomers: boolean;
  /** The signed-in person: their own job has no tech and no share. */
  me?: string | null;
};

/** Two lines of a cell. */
export type SettleCell = { top: string; bottom?: string; tone?: "warning" };

export type SettleRow = {
  /** A job open both ways is in two groups, so its own id is not enough. */
  id: string;
  /** In a sentence, as "Mark paid for Oak Cafe". */
  name: string;
  customer: SettleCell;
  tech: SettleCell;
  day: SettleCell;
  amount: SettleCell;
  /** The line under the amount names the tax, so it needs more room. */
  saysTax: boolean;
  invoice: { id: string; number: number; totalCents: number } | null;
  /** Closed as not paid (B933): Mark paid is the job's own then, which pays its invoice too. */
  unpaidJob: UnpaidJob | null;
};

export type SettleGroupWords = {
  id: string;
  title: string;
  note: string | undefined;
  /** For Settle up; null for customers and for a balance of 0. */
  tech: { techId: string; techName: string | null; balanceCents: number; name: string } | null;
};

const dayOf = (at: string, timeZone: string) => businessClock(new Date(at), timeZone).day;
const shortDay = (at: string, timeZone: string) => formatDay(dayOf(at, timeZone), DEFAULT_LOCALE);

/** The row in Money that opens the list. */
export function toSettleRow(list: JobsToSettle | undefined): { title: string; line?: string } {
  const title = t("money.toSettle.title");
  if (!list) return { title };
  if (isAllSettled(list)) return { title, line: t("money.toSettle.allSettled") };
  const withWhom =
    list.totals.customersOweCents === null
      ? t("money.toSettle.withTechs")
      : t("money.toSettle.withBoth");
  const { all } = list.counts;
  return {
    title: all === 0 ? title : t("money.toSettle.count", { count: all }),
    line: withWhom,
  };
}

/** The strip: the customers' total only when the person may see it. */
export function toSettleTotals({ totals }: JobsToSettle): { label: string; value: string }[] {
  const customers = totals.customersOweCents;
  return [
    { label: t("money.owedToYou"), value: money(totals.techsOweCents) },
    ...(customers === null
      ? []
      : [{ label: t("money.toSettle.customersOwe"), value: money(customers) }]),
    { label: t("money.youOwe"), value: money(totals.youOweCents) },
  ];
}

export function settleGroupWords(group: SettleGroup, timeZone: string): SettleGroupWords {
  const { techId, techName, totalCents: cents, jobCount: count, settledAt } = group;
  const jobs = t("money.toSettle.jobs", { count });
  if (techId === null) {
    const note = pair(jobs, money(cents));
    return { id: group.kind, title: t("money.toSettle.customersOwe"), note, tech: null };
  }
  const name = personName(techName);
  const side = cents < 0 ? "techOwes" : cents > 0 ? "youOwe" : "even";
  const since =
    settledAt === null
      ? jobs
      : t("money.toSettle.jobsSince", { count, day: shortDay(settledAt, timeZone) });
  return {
    id: techId,
    title: t(`money.toSettle.${side}`, { name, amount: money(cents) }),
    // An owner's balance can be open with no job behind it.
    note: count === 0 ? undefined : since,
    tech: cents === 0 ? null : { techId, techName, balanceCents: cents, name },
  };
}

const lineUnder = (bottom: string | null) => (bottom === null ? {} : { bottom });

function customerOf(job: JobToSettle, canSeeCustomers: boolean): SettleCell {
  const { jobTypeName: type, address } = job;
  // Only an erased customer's job has no address; one saved with no name keeps it.
  const nameless =
    canSeeCustomers && address === null
      ? t("money.toSettle.removedCustomer")
      : t("money.toSettle.jobNumber", { number: job.jobNumber });
  return {
    top: job.customerName ?? nameless,
    bottom: address ? pair(type, address) : type,
  };
}

const holderOf = ({ techId, techName }: JobToSettle, me: string | null = null): string => {
  if (techId === null) return t("money.none");
  return techId === me ? t("day.ownedByYou") : personName(techName);
};

/** Under the tech's name: what is settled with them, or what they keep. */
function techLine(job: JobToSettle, timeZone: string): string | null {
  if (job.owes === "customer") {
    if (job.settledAt !== null) {
      const day = formatDate(job.settledAt, { locale: DEFAULT_LOCALE, timeZone, show: "monthDay" });
      return t("money.toSettle.settledOn", { day });
    }
    // Neither settled nor open: a job with no split.
    return job.bothOpen ? t("money.toSettle.notSettled") : null;
  }
  if (job.bothOpen) return t("money.toSettle.customerToo");
  return job.techPercent === null ? null : t("money.toSettle.keeps", { percent: job.techPercent });
}

function closedOf(job: JobToSettle, { now, timeZone }: SettleWords): SettleCell {
  const isToday = dayOf(job.closedAt, timeZone) === businessClock(now, timeZone).day;
  const top = isToday ? t("money.toSettle.today") : shortDay(job.closedAt, timeZone);
  if (!job.invoice) {
    return { top, bottom: formatTime(job.closedAt, { locale: DEFAULT_LOCALE, timeZone }) };
  }
  const { days } = job.invoice;
  const bottom =
    days === 0 ? t("money.toSettle.sentToday") : t("money.toSettle.waiting", { count: days });
  return { top, bottom, ...(isLateToPay(days) && { tone: "warning" as const }) };
}

/**
 * The tax this amount has in it. An invoice names its own, which can be another than its job's. A
 * tech's row names the job's, for a close since their last settle-up: after it only a correction is
 * open, and what you owe a tech is their share. Null for no tax to name.
 */
function taxInAmount(job: JobToSettle, techSettledAt: string | null): string | null {
  const isCloseOpen =
    techSettledAt === null || Date.parse(job.closedAt) > Date.parse(techSettledAt);
  const jobTax = job.owes === "tech" && isCloseOpen ? job.taxCents : null;
  const tax = job.invoice ? job.invoice.taxCents : jobTax;
  return tax ? t("money.toSettle.includesTax", { amount: money(tax) }) : null;
}

function amountLine(job: JobToSettle): string | null {
  if (job.notPaid && !job.invoice) return t("jobs.list.notPaid");
  if (job.invoice) return t("money.toSettle.invoice", { number: job.invoice.number });
  if (job.owes === "tech") return t("money.status.owesYou");
  return job.owes === "business" ? t("money.status.youOwe") : null;
}

export function settleRow(
  groupId: string,
  job: JobToSettle,
  words: SettleWords,
  /** The group's last settle-up; null for customers. */
  techSettledAt: string | null = null,
): SettleRow {
  const { invoice, cents, notPaid } = job;
  const hasNoPrice = !invoice && notPaid?.totalCents === null;
  const customer = customerOf(job, words.canSeeCustomers);
  const line = amountLine(job);
  const tax = taxInAmount(job, techSettledAt);
  return {
    id: `${groupId}:${job.jobId}`,
    name: customer.top,
    customer,
    tech: {
      top: holderOf(job, words.me),
      ...lineUnder(techLine(job, words.timeZone)),
    },
    day: closedOf(job, words),
    amount: {
      top: hasNoPrice ? t("jobs.money.noPrice") : money(cents),
      ...lineUnder(line && tax ? pair(line, tax) : line),
    },
    saysTax: tax !== null,
    invoice: invoice && { id: invoice.id, number: invoice.number, totalCents: cents },
    unpaidJob: notPaid
      ? {
          id: job.jobId,
          techId: job.techId,
          techName: job.techName,
          customerName: job.customerName,
          notPaid,
        }
      : null,
  };
}
