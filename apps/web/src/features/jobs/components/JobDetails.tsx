// Details in the job panel (B374): what we know about the place and the customer. A field with
// nothing in it is left out. Open goes to the customer on the customers page (B255).
import { callUrl, type JobDetail } from "@jovi/shared";
import { type DrawerFact, DrawerFacts, DrawerNote, DrawerSection, TextLink } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLink, phoneText } from "../../ui";
import { addedByText, customFieldText } from "../detail";

/** As TextLink, on the router's link. */
const linkLook = { color: "var(--color-text-link)", fontWeight: 500, textDecoration: "none" };

function customerFacts(
  customer: NonNullable<JobDetail["customer"]>,
  isFromCustomer: boolean,
): DrawerFact[] {
  const { id, name, phone, address } = customer;
  return [
    ...(address ? [{ label: t("jobs.panel.address"), value: address }] : []),
    ...(phone
      ? [
          {
            label: t("jobs.panel.phone"),
            value: <TextLink href={callUrl(phone)}>{phoneText(phone)}</TextLink>,
          },
        ]
      : []),
    ...(isFromCustomer
      ? []
      : [
          {
            label: t("jobs.panel.customer"),
            value: (
              <AppLink href={`/customers?customer=${encodeURIComponent(id)}`} style={linkLook}>
                {name ? t("jobs.panel.openCustomer", { name }) : t("jobs.panel.openNoName")}
              </AppLink>
            ),
          },
        ]),
  ];
}

export function JobDetails({
  job,
  timeZone,
  now,
  isFromCustomer = false,
}: {
  job: JobDetail;
  timeZone: string;
  now: Date;
  /** Opened from this customer (B469): no link to them. */
  isFromCustomer?: boolean;
}) {
  const { customer, leadSource } = job;
  const addedBy = addedByText(job, timeZone, now);
  const facts: DrawerFact[] = [
    ...(addedBy === null ? [] : [{ label: t("jobs.panel.addedBy"), value: addedBy }]),
    ...(customer ? customerFacts(customer, isFromCustomer) : []),
    ...(leadSource
      ? [{ label: t("jobs.panel.foundYouOn"), value: t(`jobs.detail.source.${leadSource}`) }]
      : []),
    ...job.customFieldList.map(({ label, value }) => ({ label, value: customFieldText(value) })),
    ...(customer?.notes
      ? [{ label: t("jobs.panel.notes"), value: customer.notes, wide: true }]
      : []),
  ];
  return (
    <DrawerSection title={t("jobs.panel.details")}>
      {customer ? null : <DrawerNote>{t("jobs.detail.noAccess")}</DrawerNote>}
      {facts.length > 0 ? <DrawerFacts items={facts} /> : null}
    </DrawerSection>
  );
}
