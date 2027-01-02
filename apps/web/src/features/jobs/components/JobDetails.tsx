// Details in the job panel (B374): what we know about the place and the customer. A field with
// nothing in it is left out. Open goes to the customer on the customers page (B255). The phone, the
// address and all of it can be copied (B789).
import { callUrl, isJobOpen, type JobDetail, jobCopyText } from "@jovi/shared";
import {
  type DrawerFact,
  DrawerFacts,
  DrawerNote,
  DrawerSection,
  RowButton,
  TextLink,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { AppLink, phoneText, useCopy } from "../../ui";
import { addedByText, customFieldText } from "../detail";
import { useJobSource } from "../hooks/use-job-source";
import { SourceChoices, sourceFact } from "./SourcePart";

/** As TextLink, on the router's link. */
export const linkLook = {
  color: "var(--color-text-link)",
  fontWeight: 500,
  textDecoration: "none",
};

/** Names what was copied, so a second copy is read out too. */
const COPIED = {
  all: "jobs.copy.copied",
  phone: "jobs.copy.phoneCopied",
  address: "jobs.copy.addressCopied",
} as const;
type CopyKey = keyof typeof COPIED;

function customerFacts(
  customer: NonNullable<JobDetail["customer"]>,
  isFromCustomer: boolean,
  { copied, copy }: ReturnType<typeof useCopy<CopyKey>>,
): DrawerFact[] {
  const { id, name, phone, address } = customer;
  const copyOf = (key: "address" | "phone", text: string) => ({
    label: t(`jobs.copy.${key}`),
    onCopy: () => void copy(key, text),
    isDone: copied === key,
  });
  return [
    ...(address
      ? [{ label: t("jobs.panel.address"), value: address, copy: copyOf("address", address) }]
      : []),
    ...(phone
      ? [
          {
            label: t("jobs.panel.phone"),
            value: <TextLink href={callUrl(phone)}>{phoneText(phone)}</TextLink>,
            // The whole number, so it can be called from any app.
            copy: copyOf("phone", phone),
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

/** Where they came from. A closed job has it last, with its button, for who may change it (the API decides); an open
 * one changes it in Edit job. */
function useSourceLine(job: JobDetail) {
  const source = useJobSource(job);
  const actions = useBusinesses()[job.businessId] ?? [];
  const isTheirs = actions.includes("job.close") && actions.includes("job.view_all");
  if (isTheirs && !isJobOpen(job.status)) {
    const choices = <SourceChoices source={source} />;
    return { shown: [], toChange: [sourceFact(source)], choices };
  }
  const { leadSource } = job;
  const shown: DrawerFact[] = leadSource
    ? [{ label: t("jobs.panel.foundYouOn"), value: t(`jobs.detail.source.${leadSource}`) }]
    : [];
  return { shown, toChange: [], choices: null };
}

export function JobDetails({
  job,
  timeZone,
  now,
  isFromCustomer = false,
  lead,
}: {
  job: JobDetail;
  timeZone: string;
  now: Date;
  /** Opened from this customer (B469): no link to them. */
  isFromCustomer?: boolean;
  /** What the job is, in the new look (B905): the notes then have their own part. */
  lead?: DrawerFact[];
}) {
  const { customer } = job;
  const source = useSourceLine(job);
  const copying = useCopy<CopyKey>();
  const addedBy = addedByText(job, timeZone, now);
  const added = addedBy === null ? [] : [{ label: t("jobs.panel.addedBy"), value: addedBy }];
  const facts: DrawerFact[] = [
    ...(lead ?? added),
    ...(customer ? customerFacts(customer, isFromCustomer, copying) : []),
    ...source.shown,
    ...job.customFieldList.map(({ label, value }) => ({ label, value: customFieldText(value) })),
    ...(lead ? added : []),
    ...(customer?.notes && !lead
      ? [{ label: t("jobs.panel.notes"), value: customer.notes, wide: true }]
      : []),
    ...source.toChange,
  ];
  const { phone, address } = customer ?? {};
  const onCopyAll = () => {
    const { number, scheduledAt } = job;
    const name = customer?.name;
    const all = { jobType: job.jobType.name, number, scheduledAt, timeZone, name, phone, address };
    void copying.copy("all", jobCopyText(all));
  };
  return (
    <DrawerSection
      title={t("jobs.panel.details")}
      aside={
        phone || address ? (
          <>
            <span role="status">{copying.copied ? t(COPIED[copying.copied]) : ""}</span>{" "}
            <RowButton icon="copy" onClick={onCopyAll}>
              {t("jobs.copy.all")}
            </RowButton>
          </>
        ) : undefined
      }
    >
      {copying.isRefused ? <DrawerNote role="alert">{t("jobs.copy.refused")}</DrawerNote> : null}
      {customer ? null : <DrawerNote>{t("jobs.detail.noAccess")}</DrawerNote>}
      {facts.length > 0 ? <DrawerFacts items={facts} /> : null}
      {source.choices}
    </DrawerSection>
  );
}
