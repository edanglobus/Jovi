// The Invoice card on Owner job and Past job (B563): one row that opens the invoice page. Its own read, so
// a failure stays in the card. Only for who has `job.close` (display only: the API decides).
import { whyNoInvoice } from "@jovi/shared";
import { Button, GroupCard, ListRow, type ListRowProps } from "@jovi/ui";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import type { ComponentType } from "react";
import { t } from "../../../i18n";
import { api, useSignedIn } from "../../auth";
import { type InvoiceIds, invoiceOptions } from "../invoice-read";
import { type CardJob, cardRow } from "../invoice-view";
import { invoiceRoute } from "../routes";

type Props = { businessId: string; job: CardJob };
type CardProps = { ids: InvoiceIds; canCreate: boolean };

export function InvoiceCard({
  businessId,
  job,
  Shown = Card,
}: Props & { Shown?: ComponentType<CardProps> }) {
  const signedIn = useSignedIn();
  const actions = signedIn?.businesses[businessId] ?? [];
  if (!signedIn || !actions.includes("job.close")) return null;
  const ids = { userId: signedIn.userId, businessId, jobId: job.id };
  const canCreate = whyNoInvoice(job, actions.includes("customer.view")) === null;
  return <Shown ids={ids} canCreate={canCreate} />;
}

/** The same as one light button, beside what is owed (B957). */
export const InvoiceButton = (props: Props) => <InvoiceCard {...props} Shown={OneButton} />;

function OneButton({ ids, canCreate }: CardProps) {
  const router = useRouter();
  const { data } = useQuery(invoiceOptions(api.call, ids));
  // The card on Money says what went wrong with the read.
  if (!data?.current && !(data && canCreate)) return null;
  return (
    <Button
      size="md"
      variant="soft"
      onPress={() => router.push(invoiceRoute(ids.businessId, ids.jobId))}
    >
      {t(data.current ? "invoices.open" : "invoices.look.send")}
    </Button>
  );
}

function Card({ ids, canCreate }: CardProps) {
  const router = useRouter();
  const { data, isError, isFetching, refetch } = useQuery(invoiceOptions(api.call, ids));
  const open = () => router.push(invoiceRoute(ids.businessId, ids.jobId));
  let row: ListRowProps;
  // "Create invoice" says it all: a band over it would say it twice.
  const isNew = data !== undefined && !data?.current;
  if (data?.current) row = { ...cardRow(data, data.current), onPress: open };
  else if (data && canCreate) row = { title: t("invoices.create"), icon: "plus", onPress: open };
  // Refused, none to make, or still loading: most jobs have no invoice.
  else if (data !== undefined || !isError) return null;
  else {
    row = {
      title: t("invoices.loadFailed"),
      line: t("priced.tryAgain"),
      disabled: isFetching,
      onPress: () => void refetch(),
    };
  }
  return (
    <GroupCard {...(!isNew && { title: t("invoices.title") })}>
      <ListRow {...row} />
    </GroupCard>
  );
}
