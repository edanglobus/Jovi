// The words of Money in the new look (B958, design/v4/servlex-look picture 12): the blue bar, one row per tech and
// who didn't pay. The numbers come from @jovi/shared (money-now.ts).
import {
  type Balance,
  type Cents,
  compareBalances,
  DEFAULT_LOCALE,
  formatDate,
  formatMoney,
  type JobsToSettle,
  type JobToSettle,
  type ListedBalance,
  type MoneyPaid,
  moneyNow,
  oweLine,
  unpaidDays,
  unpaidJobs,
  weekdayName,
} from "@jovi/shared";
import type { DayCardProps } from "@jovi/ui/web";
import { t } from "../../i18n";
import { type SettleRow, type SettleWords, settleRow } from "./jobs-to-settle";

const money = (cents: number) => formatMoney(Math.abs(cents) as Cents);
/** "$540", "$532.04": the small numbers of the bar. */
const short = (cents: number) =>
  formatMoney(Math.abs(cents) as Cents, undefined, undefined, { trimZeroCents: true });

/** The bar. Without the day it says only the jobs; what is not read yet is not there. */
export function moneyBar(
  balances: readonly ListedBalance[],
  list: JobsToSettle | undefined,
  /** 0 to 6, the business's settle-up day; undefined while it is read or when they may not see it. */
  weekday: number | undefined,
): Pick<DayCardProps, "title" | "line" | "numbers"> {
  const now = moneyNow(balances, list);
  const amounts = {
    techsOwe: now.techsOweCents,
    youOwe: now.youOweCents,
    customersOwe: now.customersOweCents ?? 0,
    settled: 0,
  };
  const jobs =
    now.says === "techsOwe" && now.techsOweJobs > 0
      ? t("money.bar.fromJobs", { count: now.techsOweJobs })
      : null;
  const day =
    weekday === undefined || balances.length === 0
      ? null
      : t("money.bar.settleDay", { day: weekdayName(weekday, DEFAULT_LOCALE) });
  return {
    title: t(`money.bar.${now.says}`, { amount: money(amounts[now.says]) }),
    line: [jobs, day].filter(Boolean).join(" ") || undefined,
    numbers: [
      { value: short(now.youOweCents), label: t("money.bar.youOweLabel") },
      ...(now.customersOweCents === null
        ? []
        : [{ value: short(now.customersOweCents), label: t("money.bar.notPaid") }]),
      ...(now.jobsToSettle === null
        ? []
        : [{ value: String(now.jobsToSettle), label: t("money.bar.toSettle") }]),
    ],
  };
}

/** The bar of an owner who works alone (B1018): what customers owe and since when, and what they paid. */
export function aloneBar(
  list: JobsToSettle | undefined,
  paid: MoneyPaid | undefined,
  look: { timeZone: string; now: Date },
): Pick<DayCardProps, "title" | "line" | "numbers"> {
  const owed = list?.totals.customersOweCents;
  const since = oweLine(list, { ...look, t });
  const numbers = [
    { label: t("money.bar.paidToday"), cents: paid?.todayCents },
    { label: t("money.bar.notPaid"), cents: owed },
    { label: t("money.bar.thisMonth"), cents: paid?.monthCents },
  ];
  return {
    title: since
      ? t("money.bar.customersOwe", { amount: money(owed ?? 0) })
      : t("moneyAlone.allPaid"),
    line: since ? `${since}.` : undefined,
    numbers: numbers.flatMap(({ label, cents }) =>
      cents === undefined || cents === null ? [] : [{ label, value: short(cents) }],
    ),
  };
}

/** Who has open money, the largest first, then who is settled. */
export const openFirst = (
  balances: readonly ListedBalance[],
  me: string | null = null,
): ListedBalance[] =>
  // An owner's own jobs have no split (B992), so only money still open from before shows.
  balances.filter((one) => one.techId !== me || one.balanceCents !== 0).sort(compareBalances);

/** "2 jobs, owes you", "You owe", "Settled Dec 5": said once, under the name. */
export function techLine(tech: Balance & Partial<ListedBalance>, timeZone: string): string {
  const { balanceCents: cents, jobs = 0, settledAt } = tech;
  if (cents === 0) {
    if (!settledAt) return t("money.toSettle.allSettled");
    const day = formatDate(settledAt, { locale: DEFAULT_LOCALE, timeZone, show: "monthDay" });
    return t("money.toSettle.settledOn", { day });
  }
  const side = cents < 0 ? "owesYou" : "youOwe";
  return jobs === 0
    ? t(`money.status.${side}`)
    : t(`money.row.${side}`, { jobs: t("money.toSettle.jobs", { count: jobs }) });
}

export type UnpaidRow = Pick<SettleRow, "id" | "name" | "invoice" | "unpaidJob"> & {
  line: string;
  isLate: boolean;
  amount: string;
};

/** "Rekey, today", "Rekey, yesterday", "Rekey, 19 days ago". */
function unpaidLine(job: JobToSettle, days: number): string {
  const when =
    days === 0
      ? t("money.unpaid.today")
      : days === 1
        ? t("money.unpaid.yesterday")
        : t("money.unpaid.daysAgo", { days });
  return t("money.unpaid.line", { type: job.jobTypeName, when });
}

/** Customers who didn't pay. `elsewhere`: how many more the API has than it sent. */
export function unpaidRows(
  list: JobsToSettle | undefined,
  words: SettleWords,
): { rows: UnpaidRow[]; elsewhere: number } {
  const { jobs, count } = unpaidJobs(list);
  return {
    rows: jobs.map((job) => {
      const { id, name, invoice, unpaidJob, amount } = settleRow("unpaid", job, words);
      const { days, isLate } = unpaidDays(job, words);
      return {
        id,
        name,
        invoice,
        unpaidJob,
        amount: amount.top,
        isLate,
        line: unpaidLine(job, days),
      };
    }),
    elsewhere: count - jobs.length,
  };
}
