// Past job's Money and Timeline cards (B316, design 73:4165). The API answers the cuts; this
// only words them. Spec: agent-os/specs/2026-12-21-1030-past-job-full
import {
  type ApiClient,
  addedByTech,
  type Cents,
  type ClosedJobMoney,
  closedJobMoney,
  dateTimeFormat,
  firstNameOf,
  formatMoney,
  formatTime,
  getJobMoney,
  type JobDetail,
  type JobMoney,
  type NotPaid,
  taxPercentText,
  toldAndClosed,
  valueOrThrow,
} from "@jovi/shared";
import { t } from "../../i18n";

const LOCALE = "en-US";

const money = (cents: number, options: { trimZeroCents?: boolean } = {}) =>
  formatMoney(cents as Cents, LOCALE, "USD", options);
const below = (cents: number) => money(-cents);

/** A new read each time the screen opens, like the close photo. */
export const jobMoneyQuery = (
  api: Pick<ApiClient, "call">,
  ids: { jobId: string; businessId: string },
) => ({
  queryKey: ["jobMoney", ids.businessId, ids.jobId],
  queryFn: async (): Promise<JobMoney> =>
    valueOrThrow(
      await api.call(getJobMoney, {
        params: { jobId: ids.jobId },
        query: { businessId: ids.businessId },
      }),
    ).money,
});

export interface MoneyRow {
  label: string;
  value: string;
}

/** Whose share, not who hands it over: the tech may hold the money already. */
export function shareLabel(techName: string | null, percent: number): string {
  const name = firstNameOf(techName);
  return name
    ? t("pastJob.money.share", { name, percent })
    : t("pastJob.money.techShare", { percent });
}

/** Collected (over it the price and tax, with tax), a parts row per payer with parts (tech first), then both cuts. */
export function moneyRows(m: JobMoney): MoneyRow[] {
  const tech = m.techName ?? t("pastJob.money.theTech");
  const tax = m.taxCents ?? 0;
  const rows: MoneyRow[] = [
    ...(tax === 0
      ? []
      : [
          { label: t("newJob.price"), value: money(m.amountCents) },
          {
            label: t("priced.taxRate", { rate: taxPercentText(m.taxBasisPoints ?? 0) }),
            value: money(tax),
          },
        ]),
    {
      label: t("pastJob.money.collected", { method: t(`pastJob.money.method.${m.paymentMethod}`) }),
      value: money(m.amountCents + tax),
    },
  ];
  if (m.partsByTechCents > 0) {
    rows.push({
      label: t("pastJob.money.parts", { name: tech }),
      value: below(m.partsByTechCents),
    });
  }
  if (m.partsByBusinessCents > 0) {
    rows.push({
      label: t("pastJob.money.parts", { name: m.businessName }),
      value: below(m.partsByBusinessCents),
    });
  }
  const techShare = shareLabel(m.techName, m.techPercent);
  // Nothing to split: an owner did the job, or the tech's percent is 0.
  const isAllYours = m.techPercent === 0 && m.techCutCents === 0;
  rows.push(...(isAllYours ? [] : [{ label: techShare, value: money(m.techCutCents) }]), {
    // The tax is in the business's side: it keeps it, or hands it over.
    label: isAllYours
      ? t(tax === 0 ? "close.youKeep" : "pastJob.money.keepAndTax")
      : t(tax === 0 ? "pastJob.money.yours" : "pastJob.money.yoursAndTax", {
          percent: m.businessPercent,
        }),
    value: money(m.businessCutCents + tax),
  });
  return rows;
}

export type MoneyCard =
  | { kind: "loading"; message: string }
  | { kind: "failed"; message: string; retry: string }
  | {
      kind: "money";
      title: string;
      told?: string;
      rows: MoneyRow[];
      /** With a service fee or a part price (B1010): what the customer paid and how it splits, in place of `rows`. */
      lined?: ClosedJobMoney;
    };

/** "Told $150, closed at $220" (B795): only when a price was told and the job closed at another one. */
function toldLine(toldCents: number | null, { amountCents, taxCents }: JobMoney): string | null {
  const prices = toldAndClosed(toldCents, amountCents);
  return prices && t(taxCents ? "pastJob.money.toldBeforeTax" : "pastJob.money.told", prices);
}

export function moneyCard(
  read: { isPending: boolean; isError: boolean; data: JobMoney | undefined },
  toldCents: number | null = null,
  names: { jobName: string; customerName: string | null } = { jobName: "", customerName: null },
): MoneyCard {
  if (read.data) {
    const told = toldLine(toldCents, read.data);
    const jobName = names.jobName || t("newJob.price");
    const lined = closedJobMoney(read.data, { ...names, jobName }, t);
    return {
      kind: "money",
      title: t("pastJob.money.title"),
      ...(told && { told }),
      rows: moneyRows(read.data),
      ...(lined && { lined }),
    };
  }
  if (read.isError) {
    return { kind: "failed", message: t("pastJob.money.failed"), retry: t("pastJob.retry") };
  }
  return { kind: "loading", message: t("pastJob.money.loading") };
}

/** A job closed as not paid (B933): what the customer owes, with the tax, and no split yet. */
export function owedCard({
  amountCents,
  taxBasisPoints,
  taxCents,
  totalCents,
}: NotPaid): MoneyCard {
  const title = t("pastJob.money.title");
  if (amountCents === null) {
    return {
      kind: "money",
      title,
      rows: [{ label: t("newJob.price"), value: t("notPaid.noPrice") }],
    };
  }
  const tax = taxCents
    ? [
        { label: t("newJob.price"), value: money(amountCents) },
        {
          label: t("priced.taxRate", { rate: taxPercentText(taxBasisPoints ?? 0) }),
          value: money(taxCents),
        },
      ]
    : [];
  const owed = { label: t("notPaid.owes"), value: money(totalCents ?? amountCents) };
  return { kind: "money", title, rows: [...tax, owed] };
}

export interface TimelineLine {
  label: string;
  time: string;
}

type TimelineEntry = JobDetail["timeline"][number];

const dayOf = (at: string, timeZone: string) =>
  dateTimeFormat(LOCALE, { month: "short", day: "numeric", timeZone }).format(new Date(at));

function lineLabel(entry: TimelineEntry, job: Pick<JobDetail, "leadSource">): string {
  switch (entry.toStatus) {
    case "new": {
      if (entry.fromStatus) return t("pastJob.timeline.backToNew");
      const by = entry.byName
        ? t("pastJob.timeline.createdBy", { name: entry.byName })
        : t("pastJob.timeline.created");
      return job.leadSource
        ? t("pastJob.timeline.withSource", {
            line: by,
            source: t(`newJob.source.${job.leadSource}`),
          })
        : by;
    }
    case "accepted":
      if (addedByTech([entry])) {
        return entry.byName
          ? t("pastJob.timeline.addedBy", { name: entry.byName })
          : t("pastJob.timeline.addedByTech");
      }
      return entry.byName
        ? t("pastJob.timeline.acceptedBy", { name: entry.byName })
        : t("status.accepted");
    case "offered":
      return t("pastJob.timeline.offered");
    default:
      return t(`status.${entry.toStatus}`);
  }
}

/** Sent wins, as an older copy of the job can still say that it waits or failed. */
function closeLabel(job: JobDetail, receiptSentAt: string | null) {
  if (receiptSentAt !== null) return t("pastJob.timeline.doneReceiptSent");
  if (job.receiptFailedAt) return t("pastJob.timeline.doneReceiptFailed");
  if (job.receiptWaitsUntil) return t("pastJob.timeline.doneReceiptWaits");
  return t("status.done");
}

/**
 * Oldest first; the day goes in front of a time that is not on the close day. The close line
 * says when the receipt email went out (B319), failed or waits (B692).
 */
export function timelineLines(
  job: JobDetail,
  timeZone: string,
  receiptSentAt: string | null = null,
): TimelineLine[] {
  const close = job.timeline.findLast((entry) => entry.toStatus === "done");
  const closeDay = close ? dayOf(close.at, timeZone) : null;
  // A copy and sort(): the phone's engine has no toSorted.
  return [...job.timeline]
    .sort((a, b) => a.at.localeCompare(b.at))
    .map((entry) => {
      const time = formatTime(entry.at, { locale: LOCALE, timeZone });
      const day = dayOf(entry.at, timeZone);
      return {
        label: entry === close ? closeLabel(job, receiptSentAt) : lineLabel(entry, job),
        time: day === closeDay ? time : `${day}, ${time}`,
      };
    });
}

export function timelineCard(
  job: JobDetail,
  timeZone: string,
  receiptSentAt: string | null = null,
) {
  return {
    title: t("pastJob.timeline.title"),
    lines: timelineLines(job, timeZone, receiptSentAt),
  };
}
