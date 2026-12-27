// The Invoice card on Owner job and Past job (B563): one row that opens the invoice page. Its own read, so
// a failure stays in the card. Only for who has `job.close` (display only: the API decides).
import { whyNoInvoice } from "@jovi/shared";
import { GroupCard, ListRow, type ListRowProps } from "@jovi/ui";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { t } from "../../../i18n";
import { api, useSignedIn } from "../../auth";
import { type InvoiceIds, invoiceOptions } from "../invoice-read";
import { type CardJob, cardRow } from "../invoice-view";
import { invoiceRoute } from "../routes";

export function InvoiceCard({ businessId, job }: { businessId: string; job: CardJob }) {
  const signedIn = useSignedIn();
  const actions = signedIn?.businesses[businessId] ?? [];
  if (!signedIn || !actions.includes("job.close")) return null;
  const ids = { userId: signedIn.userId, businessId, jobId: job.id };
  const canCreate = whyNoInvoice(job, actions.includes("customer.view")) === null;
  return <Card ids={ids} canCreate={canCreate} />;
}

function Card({ ids, canCreate }: { ids: InvoiceIds; canCreate: boolean }) {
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
