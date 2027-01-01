// What is open now on Money, in the new look (B958, design/v4/servlex-look pictures 12 and 27): the blue bar's
// numbers and who didn't pay. Words are each app's own; the API sums.
import { balanceTotals } from "./balances";
import { businessClock, daysBetween } from "./calendar";
import type { JobsToSettle, JobToSettle, ListedBalance } from "./contract/ledger";
import { isLateToPay } from "./jobs-to-settle";

export interface MoneyNow {
  /** The one thing the bar says: what comes in goes before what goes out. */
  says: "techsOwe" | "youOwe" | "customersOwe" | "settled";
  techsOweCents: number;
  /** The jobs behind what the techs owe. */
  techsOweJobs: number;
  youOweCents: number;
  /** Null: not read yet, or the person may not see customers. */
  customersOweCents: number | null;
  /** Null: not read yet. */
  jobsToSettle: number | null;
}

export function moneyNow(
  balances: readonly ListedBalance[],
  list: JobsToSettle | undefined,
): MoneyNow {
  const { owedToYou, youOwe } = balanceTotals(balances);
  const customersOweCents = list?.totals.customersOweCents ?? null;
  const says = () => {
    if (owedToYou.cents > 0) return "techsOwe";
    if (youOwe.cents > 0) return "youOwe";
    return unpaidJobs(list).count > 0 ? "customersOwe" : "settled";
  };
  return {
    says: says(),
    techsOweCents: owedToYou.cents,
    techsOweJobs: owedToYou.techs.reduce((sum, { jobs }) => sum + jobs, 0),
    youOweCents: youOwe.cents,
    customersOweCents,
    jobsToSettle: list?.counts.all ?? null,
  };
}

/** Customers who didn't pay, the longest wait first as the API sends them. `count` can be more than it sent. */
export function unpaidJobs(list: JobsToSettle | undefined): { jobs: JobToSettle[]; count: number } {
  const group = list?.groups.find((one) => one.kind === "customers");
  return { jobs: group?.jobs ?? [], count: group?.jobCount ?? 0 };
}

/** Whole days it waits to be paid, on the business's calendar: since its invoice went out, else since it closed. */
export function unpaidDays(
  { invoice, closedAt }: JobToSettle,
  { timeZone, now }: { timeZone: string; now: Date },
): { days: number; isLate: boolean } {
  const day = (at: Date) => businessClock(at, timeZone).day;
  const days = invoice?.days ?? Math.max(0, daysBetween(day(new Date(closedAt)), day(now)));
  return { days, isLate: isLateToPay(days) };
}
