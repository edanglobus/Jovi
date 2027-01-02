// Money for an owner who works alone (B1018, pictures 65 and 66): nobody to settle with, so the page says what
// customers paid and still owe. Both apps draw it. Spec: agent-os/specs/2027-01-02-0800-built-app-review
import { businessClock, businessTimeToUtc, daysBetween } from "./calendar";
import { valueOrThrow } from "./contract/api-failure";
import type { ApiClient } from "./contract/client";
import { type JobListItem, type PaymentMethod, searchJobs, searchJobsTable } from "./contract/jobs";
import type { JobsToSettle, ListedBalance } from "./contract/ledger";
import { inLine } from "./format/in-line";
import type { TextEntry, TextParams } from "./i18n/translator";
import { owedOn } from "./jobs-table";
import { unpaidDays, unpaidJobs } from "./money-now";
import { paymentMethodWords } from "./payment-words";

/** Both apps spread these into their `en.ts`. */
export const moneyAloneTexts = {
  "moneyAlone.tab": "Now",
  "moneyAlone.owed": "Customers owe you {amount}",
  "moneyAlone.allPaid": "Everyone has paid",
  "moneyAlone.unread": "What customers paid and owe",
  "moneyAlone.from": {
    one: "{count} job from {day}",
    other: "{count} jobs, the oldest from {day}",
  },
  "moneyAlone.today": "today",
  "moneyAlone.yesterday": "yesterday",
  "moneyAlone.daysAgo": "{days} days ago",
  "moneyAlone.lately": "Paid lately",
  "moneyAlone.failed": "Couldn't load who paid",
  "moneyAlone.failedBody": "The jobs are saved. Check your connection and try again.",
  "moneyAlone.empty": "What customers pay shows here",
  "moneyAlone.emptyBody": "Close a job, and you see what was paid and how.",
} as const satisfies Record<string, TextEntry>;

type Say = (key: keyof typeof moneyAloneTexts, params?: TextParams) => string;

/**
 * Nobody but the person who reads it can take a job. `techs` is the calendar's list: everyone who may take jobs, also
 * on a day without any, and who left but still has one. Only what the page shows first depends on it.
 */
export const worksAlone = (techs: readonly { id: string }[], me: string | null): boolean =>
  techs.length === 1 && techs[0]?.id === me;

/** Alone, and no tech who left has open money. */
export const hasNobodyToSettle = (
  techs: readonly { id: string }[],
  balances: readonly Pick<ListedBalance, "techId" | "balanceCents">[],
  me: string | null,
): boolean =>
  worksAlone(techs, me) && balances.every((one) => one.techId === me || one.balanceCents === 0);

export interface MoneyPaid {
  todayCents: number;
  monthCents: number;
  lately: JobListItem[];
}

/** What both apps' "Paid lately" gets: a read that failed says so, and can be tried again. */
export interface PaidRead {
  data: MoneyPaid | undefined;
  /** Null while nothing failed. */
  onRetry: (() => void) | null;
}

/** A page with unpaid and imported jobs in it still has five that were paid. */
const READ = 20;
const SHOWN = 5;

/** What customers paid today and this month, and the last who did. Days are the business's. */
export async function readMoneyPaid(
  call: ApiClient["call"],
  { businessId, timeZone, now }: { businessId: string; timeZone: string; now: Date },
): Promise<MoneyPaid> {
  const { day } = businessClock(now, timeZone);
  const since = async (from: string) => {
    const body = {
      businessId,
      statuses: ["done" as const],
      doneFrom: businessTimeToUtc(from, 0, timeZone).toISOString(),
      withUnpaid: true as const,
      limit: 1,
    };
    return valueOrThrow(await call(searchJobsTable, { body })).totals.paidCents;
  };
  const [todayCents, monthCents, jobs] = await Promise.all([
    since(day),
    since(`${day.slice(0, 8)}01`),
    call(searchJobs, { body: { businessId, statuses: ["done"], limit: READ } }),
  ]);
  return { todayCents, monthCents, lately: paidJobs(valueOrThrow(jobs).items) };
}

const centsOf = ({ amountCents, taxCents }: JobListItem) => (amountCents ?? 0) + (taxCents ?? 0);

/** The last five who paid, the newest first. A file's job was paid long ago. */
export const paidJobs = (jobs: readonly JobListItem[]): JobListItem[] =>
  jobs
    .filter((job) => job.closedAt && !job.imported && owedOn(job) === null && centsOf(job) > 0)
    .sort((a, b) => Date.parse(b.closedAt ?? "") - Date.parse(a.closedAt ?? ""))
    .slice(0, SHOWN);

const dayWord = (days: number, t: Say): string => {
  if (days <= 0) return t("moneyAlone.today");
  return days === 1 ? t("moneyAlone.yesterday") : t("moneyAlone.daysAgo", { days });
};

/** Names of apps keep their capital. */
const methodWord = (method: PaymentMethod) =>
  method === "zelle" || method === "venmo"
    ? paymentMethodWords[method]
    : inLine(paymentMethodWords[method]);

interface Look {
  timeZone: string;
  now: Date;
  t: Say;
}

export interface PaidRow {
  id: string;
  title: string;
  /** "Rekey, card, today". */
  line: string;
  cents: number;
}

export function paidRow(job: JobListItem, { timeZone, now, t }: Look): PaidRow {
  const { id, customerName, jobType, paymentMethod, closedAt } = job;
  const day = (at: Date) => businessClock(at, timeZone).day;
  const ago = daysBetween(day(new Date(closedAt ?? now)), day(now));
  const words = [
    customerName ? jobType.name : null,
    paymentMethod && methodWord(paymentMethod),
    dayWord(ago, t),
  ];
  return {
    id,
    title: customerName ?? jobType.name,
    line: words.filter(Boolean).join(", "),
    cents: centsOf(job),
  };
}

/** The blue bar: what customers owe and since when. Who owes is never guessed before it is read. */
export function aloneTitle(
  list: JobsToSettle | undefined,
  { money, ...look }: Look & { money: (cents: number) => string },
): { title: string; line: string | null } {
  const line = oweLine(list, look);
  const owed = list?.totals.customersOweCents;
  // Not read yet, or not for this person to see.
  if (owed === undefined || owed === null) return { title: look.t("moneyAlone.unread"), line };
  if (!line) return { title: look.t("moneyAlone.allPaid"), line };
  const amount = money(owed);
  return { title: look.t("moneyAlone.owed", { amount }), line };
}

/** "1 job from today", "3 jobs, the oldest from 19 days ago"; null when nobody owes. */
export function oweLine(list: JobsToSettle | undefined, { timeZone, now, t }: Look): string | null {
  const { jobs, count } = unpaidJobs(list);
  if (jobs.length === 0) return null;
  const oldest = Math.max(...jobs.map((job) => unpaidDays(job, { timeZone, now }).days));
  return t("moneyAlone.from", { count, day: dayWord(oldest, t) });
}
