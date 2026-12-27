// A job that came in with an owner's file (B856): what the file said and where it came from. It has no time of
// day and no split of ours, and nothing on it can be changed, so Past job shows none of its other cards.
// Spec: agent-os/specs/2026-12-27-0930-import-past-jobs
import {
  businessClock,
  type Cents,
  DEFAULT_LOCALE,
  formatMoney,
  type JobDetail,
  type JobImported,
  jobsDayText,
  usPhoneText,
} from "@jovi/shared";
import { t } from "../../i18n";
import type { MoneyRow } from "./past-job-money";

const money = (cents: number) => formatMoney(cents as Cents, DEFAULT_LOCALE);
/** What the file doesn't say is said so: $0 would look like an answer. */
const moneyOrNot = (cents: number | null) =>
  cents === null ? t("insights.notKnown") : money(cents);

const row = (label: string, value: string | null | undefined): MoneyRow[] =>
  value ? [{ label, value }] : [];

/** The page's cards, each a title over its rows, and the line on where the job came from. */
export function importedJobView(job: JobDetail, from: JobImported, timeZone: string, now: Date) {
  const { customer } = job;
  const dayOf = (at: Date) => businessClock(at, timeZone).day;
  const today = dayOf(now);
  const came = { file: from.fileName, day: jobsDayText(dayOf(new Date(from.importedAt)), today) };
  return {
    title: t("pastJob.title", { jobType: job.jobType.name, number: job.number }),
    day: jobsDayText(from.day, today),
    details: [
      ...row(t("pastJob.imported.customer"), customer?.name ?? from.customerName),
      ...row(t("newJob.phone"), customer ? usPhoneText(customer.phone) : null),
      ...row(t("newJob.address"), from.address ?? customer?.address),
      ...row(t("pastJob.imported.tech"), job.techName),
      ...row(t("pastJob.imported.note"), from.notes),
    ],
    money: [
      { label: t("newJob.price"), value: money(from.amountCents) },
      ...row(
        t("pastJob.imported.quoted"),
        job.quotedPriceCents === null ? null : money(job.quotedPriceCents),
      ),
      { label: t("pastJob.imported.parts"), value: moneyOrNot(from.partsCents) },
      { label: t("pastJob.imported.techPay"), value: moneyOrNot(from.techPayCents) },
      { label: t("pastJob.imported.kept"), value: moneyOrNot(from.keptCents) },
    ],
    cameFrom: from.sheet
      ? t("pastJob.imported.rowOfSheet", { ...came, row: from.row, sheet: from.sheet })
      : t("pastJob.imported.row", { ...came, row: from.row }),
  };
}
