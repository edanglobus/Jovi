// A closed job in the new look (B902, design/v4/servlex-look 6-jobs): the words of its page. The money is the API's.
import {
  type Cents,
  closedJobLine,
  closedJobZone,
  firstNameOf,
  formatMoney,
  type JobDetail,
  type JobMoney,
  STEP_LOOK,
  shownStart,
} from "@jovi/shared";
import type { FactRow, HistoryEvent } from "@jovi/ui";
import { t } from "../../i18n";
import { historyEvents, timeOrDay, type Zone } from "../job-page";
import { commas, dayText, moneyText } from "../job-words";

type Fact = Pick<FactRow, "key" | "label" | "value">;

const closeOf = (job: JobDetail) => job.timeline.findLast(({ toStatus }) => toStatus === "done");

export const closedZone: (job: JobDetail, timeZone: string) => Zone = closedJobZone;

/** "Closed today, 3:40 PM, by Dana". */
export const closedLine = (job: JobDetail, zone: Zone): string => closedJobLine(job, zone, t);

/** Under the title. While it is not paid, when it closed stands with what is owed (../components/OwedCard). */
export const closedSubtitle = (job: JobDetail, zone: Zone): string =>
  job.notPaid ? commas([job.jobType.name, job.customer?.address ?? null]) : closedLine(job, zone);

/** "Grace owes you", "$216.50", "Closed today, 9:07 AM". Null once it is paid. */
export function owedWords(job: JobDetail, zone: Zone) {
  if (!job.notPaid) return null;
  const { notPaid: _, ...closed } = job;
  const name = firstNameOf(job.customer?.name);
  const { totalCents } = job.notPaid;
  return {
    title: name ? t("jobPage.owesYou", { name }) : t("jobPage.customerOwesYou"),
    amount: totalCents === null ? t("jobPage.noPriceYet") : formatMoney(totalCents as Cents),
    line: closedJobLine({ ...closed, timeline: withNoName(job.timeline) }, zone, t),
  };
}

const withNoName = (timeline: JobDetail["timeline"]) =>
  timeline.map((entry) => ({ ...entry, byName: null }));

/** The day it was planned for, when it was done on another one (B627). */
function plannedText(job: JobDetail, { timeZone }: Zone): string | null {
  if (job.scheduledAt === null) return null;
  const { plannedStart } = shownStart(
    { status: job.status, plannedStart: job.scheduledAt, closedAt: closeOf(job)?.at ?? null },
    timeZone,
  );
  return plannedStart ? dayText(plannedStart, timeZone) : null;
}

export function closedFacts(job: JobDetail, zone: Zone, me: string | null): Fact[] {
  const { jobType, number, techId, techName, leadSource } = job;
  const planned = plannedText(job, zone);
  return [
    {
      key: "job",
      label: t("jobPage.job"),
      value: t("pastJob.title", { jobType: jobType.name, number }),
    },
    ...(planned ? [{ key: "planned", label: t("jobPage.plannedFor"), value: planned }] : []),
    {
      key: "tech",
      label: t(techId !== null && techId === me ? "jobPage.who" : "jobPage.tech"),
      value:
        techId !== null && techId === me ? t("day.ownedByYou") : (techName ?? t("person.removed")),
    },
    ...(job.cancelReason ? [{ key: "why", label: t("jobPage.why"), value: job.cancelReason }] : []),
    ...(leadSource
      ? [
          {
            key: "source",
            label: t("jobPage.foundUs"),
            value: t(`newJob.source.${leadSource}`),
          },
        ]
      : []),
  ];
}

/** A canceled job's money: what the customer was told. */
export const toldFact = ({ quotedPriceCents }: JobDetail): Fact => ({
  key: "told",
  label: t("jobPage.price"),
  value: quotedPriceCents === null ? t("jobPage.noPrice") : moneyText(quotedPriceCents),
});

/** What the parts cost, by who paid for them. */
export function partsRows(money: JobMoney): Fact[] {
  const { partsByTechCents, partsByBusinessCents, techName, businessName } = money;
  return [
    { key: "tech", name: techName ?? t("pastJob.money.theTech"), cents: partsByTechCents },
    { key: "business", name: businessName, cents: partsByBusinessCents },
  ]
    .filter(({ cents }) => cents > 0)
    .map(({ key, name, cents }) => ({
      key,
      label: t("jobPage.partsPaidBy", { name }),
      value: moneyText(cents),
    }));
}

/** Sent wins, as an older copy of the job can still say that it waits or failed. */
function receiptEvent(
  job: JobDetail,
  sentAt: string | null,
  zone: Zone,
): Omit<HistoryEvent, "key"> | null {
  if (sentAt !== null) {
    return {
      title: t("jobPage.receiptSent"),
      time: timeOrDay(sentAt, zone),
      color: STEP_LOOK.done.color,
    };
  }
  if (job.receiptFailedAt) {
    const time = timeOrDay(job.receiptFailedAt, zone);
    return { title: t("pastJob.receipt.failed"), time, color: STEP_LOOK.late.color };
  }
  if (job.receiptWaitsUntil)
    return { title: t("jobPage.receiptWaits"), time: "", color: STEP_LOOK.offered.color };
  return null;
}

/** The steps, and over them what happened to the receipt. */
export function closedHistory(
  job: JobDetail,
  receiptSentAt: string | null,
  zone: Zone,
): HistoryEvent[] {
  const receipt = receiptEvent(job, receiptSentAt, zone);
  return [
    ...(receipt ? [{ key: "receipt", ...receipt }] : []),
    ...historyEvents(job.timeline, job.techName, zone),
  ];
}
