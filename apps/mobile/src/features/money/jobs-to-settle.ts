// Jobs to settle (B670): the read, and what the list says. The API groups, counts and sums.
// Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle, design/v4/job-by-link/phone-12-jobs-to-settle.png
import {
  type ApiResult,
  businessClock,
  type Cents,
  DEFAULT_LOCALE,
  dayMoneyText,
  formatDay,
  formatMoney,
  getJobsToSettle,
  isAllSettled,
  isLateToPay,
  isRefused,
  type JobsToSettle,
  type JobToSettle,
  type NotPaid,
  type Refused,
  refusedOf,
  type SettleGroup,
  type StepColor,
  unpaidDays,
  valueOrThrow,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import type { UnpaidJob } from "../not-paid";
import { balanceState } from "./balance";
import { firstNames } from "./owner-balances";
import { type SavedView, savedView } from "./saved";

export const jobsToSettleKey = (businessId: string) => ["jobsToSettle", businessId] as const;

/** A refusal is an answer, not an error: under an error the names from before would stay (B566). */
export async function readJobsToSettle(
  call: (
    route: typeof getJobsToSettle,
    input: { query: { businessId: string } },
  ) => Promise<ApiResult<JobsToSettle>>,
  businessId: string,
): Promise<JobsToSettle | Refused> {
  const answer = await call(getJobsToSettle, { query: { businessId } });
  return refusedOf(answer) ?? valueOrThrow(answer);
}

const money = (cents: number) => formatMoney(Math.abs(cents) as Cents);

/** What the words need besides the list. */
export type SettleLook = {
  /** Undefined until it is read: no day shows, as the phone's own zone could be wrong. */
  timeZone: string | undefined;
  now: Date;
  /** The person's actions in this business. */
  actions: readonly string[];
};

/** What waits in Money over every business the person owns. */
export function moneyWaiting(lists: readonly JobsToSettle[]) {
  // Money is never added across businesses: with two, only the sign says it.
  const cents = lists.length === 1 ? (lists[0]?.totals.customersOweCents ?? 0) : 0;
  return {
    isWaiting: lists.some((list) => !isAllSettled(list)),
    toCollect: cents > 0 ? t("more.toCollect", { amount: dayMoneyText(cents) }) : null,
  };
}

/** The row in Money that opens the list. */
export function toSettleRow(list: JobsToSettle | Refused | undefined): {
  title: string;
  line?: string;
} {
  const title = t("money.toSettle.title");
  if (!list || isRefused(list)) return { title };
  if (isAllSettled(list)) return { title, line: t("money.toSettle.allSettled") };
  const onlyTechs = list.totals.customersOweCents === null;
  const count = list.counts.all;
  return {
    title: count === 0 ? title : t("money.toSettle.count", { count }),
    line: t(onlyTechs ? "money.toSettle.withTechs" : "money.toSettle.withBoth"),
  };
}

export type SettleGroupView = {
  id: string;
  title: string;
  /** The title's color in the new look: red is not paid, orange is to pay, green is coming to the owner. */
  titleStep: StepColor | undefined;
  /** Under the title: how many jobs since the last settle-up. */
  line: string | undefined;
  /** The customers' sum. A tech's is in the title. */
  amount: string | undefined;
  /** For Settle up; null when there is no button. */
  settle: { techId: string; techName: string | null; balanceCents: number; spoken: string } | null;
};

const dayText = (at: string, timeZone: string) =>
  formatDay(businessClock(new Date(at), timeZone).day, DEFAULT_LOCALE);

function jobsLine({ jobCount: count, settledAt }: SettleGroup, timeZone: string | undefined) {
  // An owner's balance can be open with no job behind it.
  if (count === 0) return undefined;
  return settledAt === null || timeZone === undefined
    ? t("money.owner.jobs", { count })
    : t("money.owner.jobsSince", { count, day: dayText(settledAt, timeZone) });
}

/** `groups`: every group on the page, so two techs with one first name are told apart. */
export function settleGroupView(
  group: SettleGroup,
  look: SettleLook,
  groups: readonly SettleGroup[] = [group],
): SettleGroupView {
  const { techId, techName, totalCents: cents } = group;
  if (techId === null) {
    const title = t("money.toSettle.customersOwe");
    return {
      id: group.kind,
      title,
      titleStep: "late",
      line: undefined,
      amount: money(cents),
      settle: null,
    };
  }
  const name = personName(techName);
  const first = firstNames(groups.filter((one) => one.techId !== null))(group);
  const words = { name: first, amount: money(cents) };
  const title =
    cents < 0
      ? t("money.owner.techOwesAmount", words)
      : cents > 0
        ? t("money.owner.youOweOne", words)
        : t("money.toSettle.even", { name: first });
  const canSettle = cents !== 0 && look.actions.includes("settlement.manage");
  return {
    id: techId,
    title,
    titleStep: cents < 0 ? "done" : cents > 0 ? "needsTech" : undefined,
    line: jobsLine(group, look.timeZone),
    amount: undefined,
    settle: canSettle
      ? {
          techId,
          techName,
          balanceCents: cents,
          spoken: t("money.owner.settleUpWith", { name }),
        }
      : null,
  };
}

const pair = (first: string, second: string) => t("money.toSettle.pair", { first, second });

export type InvoiceToPay = {
  id: string;
  number: number;
  totalCents: number;
  customerName: string | null;
};

/** What Mark paid is about: a job closed as not paid (B933), else its sent invoice. */
export type ToPay = { job: UnpaidJob } | { invoice: InvoiceToPay };

export type SettleJobView = {
  id: string;
  title: string;
  line: string;
  isLate: boolean;
  /** A tech's job: the amount and who owes it. A customer's has Mark paid there. */
  amount: { text: string; owes: string | null } | null;
  toPay: ToPay | null;
};

function jobName(job: JobToSettle, actions: readonly string[]): string {
  if (job.customerName) return job.customerName;
  // Only an erased customer's job has no address; one saved with no name keeps it.
  return job.address === null && actions.includes("customer.view")
    ? t("money.toSettle.removedCustomer")
    : t("money.toSettle.jobNumber", { number: job.jobNumber });
}

/** "today", "Sat, Dec 19"; null while the business zone is not read yet. */
function closedDay(closedAt: string, timeZone: string | undefined, now: Date): string | null {
  if (timeZone === undefined) return null;
  const isToday =
    businessClock(new Date(closedAt), timeZone).day === businessClock(now, timeZone).day;
  return isToday ? t("money.toSettle.today") : dayText(closedAt, timeZone);
}

/** "Rekey · today", "Rekey · Sat, Dec 19". */
function workLine({ jobTypeName, closedAt }: JobToSettle, { timeZone, now }: SettleLook): string {
  const day = closedDay(closedAt, timeZone, now);
  return day === null ? jobTypeName : pair(jobTypeName, day);
}

const unpaidOf = (
  { jobId: id, techId, techName, customerName }: JobToSettle,
  notPaid: NotPaid,
): UnpaidJob => ({ id, techId, techName, customerName, notPaid });

export function settleJobView(job: JobToSettle, look: SettleLook): SettleJobView {
  const { jobId: id, invoice, notPaid, cents, owes } = job;
  const title = jobName(job, look.actions);
  if (notPaid && !invoice) {
    const day = closedDay(job.closedAt, look.timeZone, look.now);
    const owed = notPaid.totalCents === null ? t("notPaid.noPrice") : money(cents);
    return {
      id,
      title,
      line: day === null ? owed : pair(owed, day),
      isLate: false,
      amount: null,
      toPay: { job: unpaidOf(job, notPaid) },
    };
  }
  if (invoice) {
    const { days } = invoice;
    const wait = days === 0 ? t("money.toSettle.today") : t("money.toSettle.days", { count: days });
    return {
      id,
      title,
      line: pair(money(cents), wait),
      isLate: isLateToPay(days),
      amount: null,
      toPay: notPaid
        ? { job: unpaidOf(job, notPaid) }
        : {
            invoice: {
              id: invoice.id,
              number: invoice.number,
              totalCents: cents,
              customerName: job.customerName,
            },
          },
    };
  }
  const who =
    owes === null
      ? null
      : t(owes === "business" ? "money.toSettle.youOwe" : "money.toSettle.owesYou");
  return {
    id,
    title,
    line: workLine(job, look),
    isLate: false,
    amount: { text: money(cents), owes: who },
    toPay: null,
  };
}

/** Who didn't pay, on Money itself (B958): "Delmar Jewelers", "19 days ago", "$450". */
export function unpaidJobRow(
  job: JobToSettle,
  look: SettleLook,
): Omit<SettleJobView, "amount" | "line"> & { line: string | undefined; amount: string } {
  const { id, title, toPay } = settleJobView(job, look);
  const { timeZone, now } = look;
  const wait = timeZone === undefined ? null : unpaidDays(job, { timeZone, now });
  const hasNoPrice = !job.invoice && job.notPaid?.totalCents === null;
  return {
    id,
    title,
    line: wait ? waitWords(wait.days) : undefined,
    isLate: wait?.isLate ?? false,
    amount: hasNoPrice ? t("notPaid.noPrice") : money(job.cents),
    toPay,
  };
}

function waitWords(days: number): string {
  if (days === 0) return t("money.unpaid.today");
  return days === 1 ? t("money.unpaid.yesterday") : t("money.unpaid.daysAgo", { days });
}

export type ToSettleView =
  | ({ state: "ready"; list: JobsToSettle } & SavedView)
  /** `canRetry`: a read failed, so Try again shows. */
  | { state: "waiting"; message: string; canRetry: boolean };

/** What the page shows. A failed read keeps the last list, with its time and no button that sends. */
export function toSettleView(
  read: {
    data: JobsToSettle | Refused | undefined;
    isPending: boolean;
    errorCode: string | null;
    dataUpdatedAt: number;
  },
  offline: boolean,
  look: SettleLook,
): ToSettleView {
  const { data } = read;
  if (data && isRefused(data)) {
    return { state: "waiting", message: t("money.toSettle.refused"), canRetry: true };
  }
  if (!data) {
    const state = balanceState({ ...read, hasData: false });
    const shown = state === "ready" ? "failed" : state;
    return {
      state: "waiting",
      message: t(`money.toSettle.${shown}`),
      canRetry: shown !== "loading",
    };
  }
  return { state: "ready", list: data, ...savedView(read, offline, look) };
}
