// A job of an import in the panel (B856): what the file said and where it came from. It has no time
// of day, its money is no split of ours, and nothing on it can be changed, so no other card shows.
// Spec: agent-os/specs/2026-12-27-0930-import-past-jobs
import {
  type Cents,
  callUrl,
  formatMoney,
  type JobDetail,
  type JobImported,
  jobsDayText,
} from "@jovi/shared";
import { type DrawerFact, DrawerFacts, DrawerNote, DrawerSection, TextLink } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLink, phoneText } from "../../ui";
import { monthDay } from "../jobs";
import { linkLook } from "./JobDetails";

const money = (cents: number) => formatMoney(cents as Cents);
/** What the file doesn't say is said so: 0 or a dash would look like an answer. */
const moneyOrNot = (cents: number | null) =>
  cents === null ? t("jobs.imported.notKnown") : money(cents);

function whoFacts(job: JobDetail, imported: JobImported, isFromCustomer: boolean): DrawerFact[] {
  const { customer } = job;
  const address = imported.address ?? customer?.address;
  return [
    ...(address ? [{ label: t("jobs.panel.address"), value: address }] : []),
    ...(customer?.phone
      ? [
          {
            label: t("jobs.panel.phone"),
            value: <TextLink href={callUrl(customer.phone)}>{phoneText(customer.phone)}</TextLink>,
          },
        ]
      : []),
    ...(customer && !isFromCustomer
      ? [
          {
            label: t("jobs.panel.customer"),
            value: (
              <AppLink
                href={`/customers?customer=${encodeURIComponent(customer.id)}`}
                style={linkLook}
              >
                {customer.name
                  ? t("jobs.panel.openCustomer", { name: customer.name })
                  : t("jobs.panel.openNoName")}
              </AppLink>
            ),
          },
        ]
      : []),
    ...(job.techName ? [{ label: t("jobs.imported.tech"), value: job.techName }] : []),
    ...(imported.notes
      ? [{ label: t("jobs.panel.notes"), value: imported.notes, wide: true }]
      : []),
  ];
}

function cameFrom({ fileName: file, sheet, row, importedAt }: JobImported, timeZone: string) {
  const day = monthDay(importedAt, timeZone);
  return sheet
    ? t("jobs.imported.rowOfSheet", { row, sheet, file, day })
    : t("jobs.imported.row", { row, file, day });
}

export function ImportedJob({
  job,
  imported,
  timeZone,
  today,
  isFromCustomer,
}: {
  job: JobDetail;
  imported: JobImported;
  timeZone: string;
  /** The business's day now. */
  today: string;
  isFromCustomer: boolean;
}) {
  return (
    <>
      <DrawerSection title={t("jobs.panel.details")}>
        <DrawerFacts
          items={[
            { label: t("jobs.imported.day"), value: jobsDayText(imported.day, today) },
            ...whoFacts(job, imported, isFromCustomer),
          ]}
        />
      </DrawerSection>
      <DrawerSection title={t("jobs.money.title")}>
        <DrawerFacts
          items={[
            { label: t("jobs.imported.price"), value: money(imported.amountCents) },
            ...(job.quotedPriceCents === null
              ? []
              : [{ label: t("jobs.imported.quoted"), value: money(job.quotedPriceCents) }]),
            { label: t("jobs.imported.parts"), value: moneyOrNot(imported.partsCents) },
            { label: t("jobs.imported.techPay"), value: moneyOrNot(imported.techPayCents) },
            { label: t("jobs.imported.kept"), value: moneyOrNot(imported.keptCents) },
          ]}
        />
      </DrawerSection>
      <DrawerSection title={t("jobs.imported.from")}>
        <DrawerNote>{cameFrom(imported, timeZone)}</DrawerNote>
        <DrawerNote>{t("jobs.imported.undo")}</DrawerNote>
      </DrawerSection>
    </>
  );
}
