// The words of Mark paid on a job closed as not paid (B933). The rules are in @jovi/shared `mark-paid`.
// Spec: agent-os/specs/2026-12-29-1700-close-not-paid
import {
  type Cents,
  closeAskTitle,
  firstNameOf,
  formatMoney,
  isPaidElsewhere,
  type JobStatus,
  markPaidShown,
  type NotPaid,
  type PaidDraft,
  paidTotal,
} from "@jovi/shared";
import { t } from "../../i18n";
import { moneyText } from "../job-words";

/** The job as its row or its page has it. */
export interface UnpaidJob {
  id: string;
  techId: string | null;
  techName: string | null;
  customerName: string | null;
  notPaid: NotPaid;
}

const money = (cents: number) => formatMoney(cents as Cents);

type Row = Omit<UnpaidJob, "notPaid"> & {
  status: JobStatus;
  notPaid?: NotPaid | null | undefined;
};

/** The job of a row or a page with Mark paid on it; null: none. */
export const toMarkPaid = (
  row: Row,
  actions: readonly string[],
  userId: string | null,
): UnpaidJob | null => {
  const { id, techId, techName, customerName, notPaid, status } = row;
  return notPaid && markPaidShown({ status, notPaid, techId }, actions, userId)
    ? { id, techId, techName, customerName, notPaid }
    : null;
};

/** "$160 not paid", or that it has no price yet. */
export const owedText = (cents: number | null): string =>
  cents === null ? t("notPaid.owedNoPrice") : t("notPaid.owed", { amount: moneyText(cents) });

/** The same where a paid job has its amount; undefined: it is not closed as not paid. */
export const owedAmount = ({ notPaid }: Pick<Row, "notPaid">): string | undefined => {
  if (!notPaid) return undefined;
  return notPaid.totalCents === null ? t("close.notPaid") : owedText(notPaid.totalCents);
};

/** Null: they close their own job, which has nobody else in it. */
export const techOf = (job: UnpaidJob, userId: string | null): string | null =>
  job.techId === null || job.techId === userId
    ? null
    : firstNameOf(job.techName) || t("close.owner.tech");

export function sheetTitle({ customerName }: UnpaidJob): string {
  const name = firstNameOf(customerName);
  return name ? t("notPaid.title", { name }) : t("notPaid.titleNoName");
}

/** With a price: "How did Grace pay $216.50?" (design/v4/servlex-look 32, "They paid me"). Null: the price is asked first. */
export const askTitle = ({ customerName, notPaid }: UnpaidJob): string | null =>
  notPaid.totalCents === null ? null : closeAskTitle(customerName, notPaid.totalCents, t);

/** Whose part is counted now; nothing on an owner's own job. */
export function countedLine(techName: string | null, hasShare: boolean): string | undefined {
  if (techName !== null) return t("notPaid.counted.tech", { name: techName });
  return hasShare ? t("notPaid.counted.mine") : undefined;
}

/** With a tax the price is not all that is paid. */
export function taxLine(draft: PaidDraft, notPaid: NotPaid): string | null {
  const total = paidTotal(draft, notPaid);
  return total === null || !notPaid.taxBasisPoints
    ? null
    : t("notPaid.withTax", { total: money(total) });
}

export function sendLabel(draft: PaidDraft, notPaid: NotPaid): string {
  const total = paidTotal(draft, notPaid);
  return total === null ? t("notPaid.send") : t("notPaid.sendAmount", { amount: money(total) });
}

/** What a failed try says, and whether it can go again. */
export function failure(code: string | null): { text: string; isOver: boolean } {
  if (isPaidElsewhere(code)) return { text: t("notPaid.changed"), isOver: true };
  // No answer: it may be paid already, and the same key never pays twice.
  const isUnsure = code === null || code === "service_unavailable" || code === "session_ended";
  return { text: t(isUnsure ? "common.noAnswer" : "notPaid.failed"), isOver: false };
}
