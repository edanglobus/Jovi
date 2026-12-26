// Jobs to settle (B670): the read, and what the list says. The API groups, counts and sums.
// Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle, design/v4/job-by-link/phone-12-jobs-to-settle.png
import {
  type ApiResult,
  businessClock,
  type Cents,
  DEFAULT_LOCALE,
  formatDate,
  formatDay,
  formatMoney,
  formatTime,
  getJobsToSettle,
  isAllSettled,
  isLateToPay,
  isRefused,
  type JobsToSettle,
  type JobToSettle,
  type Refused,
  refusedOf,
  type SettleGroup,
  valueOrThrow,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import { balanceState } from "./balance";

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

export function settleGroupView(group: SettleGroup, look: SettleLook): SettleGroupView {
  const { techId, techName, totalCents: cents } = group;
  if (techId === null) {
    const title = t("money.toSettle.customersOwe");
    return { id: group.kind, title, line: undefined, amount: money(cents), settle: null };
  }
  const name = personName(techName);
  const words = { name, amount: money(cents) };
  const title =
    cents < 0
      ? t("money.owner.techOwesAmount", words)
      : cents > 0
        ? t("money.owner.youOweOne", words)
        : t("money.toSettle.even", { name });
  const canSettle = cents !== 0 && look.actions.includes("settlement.manage");
  return {
    id: techId,
    title,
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

export type InvoiceToPay = { id: string; number: number; totalCents: number };

export type SettleJobView = {
  id: string;
  title: string;
  line: string;
  isLate: boolean;
  /** A tech's job: the amount and who owes it. A customer's has Mark paid there. */
  amount: { text: string; owes: string | null } | null;
  invoice: InvoiceToPay | null;
};

function jobName(job: JobToSettle, actions: readonly string[]): string {
  if (job.customerName) return job.customerName;
  return actions.includes("customer.view")
    ? t("money.toSettle.removedCustomer")
    : t("money.toSettle.jobNumber", { number: job.jobNumber });
}

/** "Rekey · today", "Rekey · Sat, Dec 19". */
function workLine({ jobTypeName, closedAt }: JobToSettle, { timeZone, now }: SettleLook): string {
  if (timeZone === undefined) return jobTypeName;
  const isToday =
    businessClock(new Date(closedAt), timeZone).day === businessClock(now, timeZone).day;
  return pair(jobTypeName, isToday ? t("money.toSettle.today") : dayText(closedAt, timeZone));
}

export function settleJobView(job: JobToSettle, look: SettleLook): SettleJobView {
  const { jobId: id, invoice, cents, owes } = job;
  const title = jobName(job, look.actions);
  if (invoice) {
    const { days } = invoice;
    const wait = days === 0 ? t("money.toSettle.today") : t("money.toSettle.days", { count: days });
    return {
      id,
      title,
      line: pair(money(cents), wait),
      isLate: isLateToPay(days),
      amount: null,
      invoice: { id: invoice.id, number: invoice.number, totalCents: cents },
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
    invoice: null,
  };
}

export type ToSettleView =
  | { state: "ready"; list: JobsToSettle; saved: string | null; canSend: boolean }
  /** `canRetry`: a read failed, so Try again shows. */
  | { state: "waiting"; message: string; canRetry: boolean };

/** Today's time alone, or the day with it. */
function savedAt(at: number, { timeZone, now }: SettleLook): string {
  // Before the business zone is read, the phone's own is close enough for "how old is this".
  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const format = { locale: DEFAULT_LOCALE, timeZone: zone };
  const time = formatTime(new Date(at), format);
  const isToday = businessClock(new Date(at), zone).day === businessClock(now, zone).day;
  return isToday ? time : pair(formatDate(new Date(at), { ...format, show: "monthDay" }), time);
}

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
  const { data, errorCode } = read;
  if (data && isRefused(data)) {
    return { state: "waiting", message: t("money.toSettle.refused"), canRetry: true };
  }
  const state = balanceState({ ...read, hasData: false });
  if (!data) {
    const shown = state === "ready" ? "failed" : state;
    return {
      state: "waiting",
      message: t(`money.toSettle.${shown}`),
      canRetry: shown !== "loading",
    };
  }
  const isOffline = offline || state === "offline";
  const isFresh = !isOffline && errorCode === null;
  const time = savedAt(read.dataUpdatedAt, look);
  return {
    state: "ready",
    list: data,
    saved: isFresh
      ? null
      : t(isOffline ? "money.toSettle.savedOffline" : "money.toSettle.savedFailed", { time }),
    canSend: isFresh,
  };
}
