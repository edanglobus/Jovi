import { isUuid } from "@jovi/shared";
import { useParams } from "@tanstack/react-router";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import {
  Banner,
  EmptyState,
  ErrorState,
  LoadingState,
  OfflineBanner,
  viewAllBusiness,
} from "../../ui";
import { InvoiceScreen } from "../components/InvoiceScreen";
import { type NotReadyState, useInvoice } from "../hooks/use-invoice";

/** `/jobs/$jobId/invoice`: see, resend and mark a job's invoice paid (B336, light F16). */
export function InvoicePage() {
  const { jobId = "" } = useParams({ strict: false }) as { jobId?: string };
  const businesses = useBusinesses();
  const businessId = viewAllBusiness(businesses);
  const actions = businessId === null ? [] : (businesses[businessId] ?? []);
  if (businessId === null || !actions.includes("job.close")) {
    return (
      <EmptyState icon="user" title={t("invoices.noAccess")} body={t("invoices.noAccessBody")} />
    );
  }
  if (!isUuid(jobId)) return <NoJob />;
  return (
    // Another job or business starts from nothing: no version, check or answer moves over.
    <JobInvoice
      key={`${businessId} ${jobId}`}
      businessId={businessId}
      jobId={jobId}
      canUndo={actions.includes("job.change_amount_after_close")}
    />
  );
}

const NoJob = () => (
  <EmptyState icon="briefcase" title={t("invoices.noJob")} body={t("invoices.noJobBody")} />
);

function NotReady({ state, onRetry }: { state: NotReadyState; onRetry: () => void }) {
  if (state === "no_job") return <NoJob />;
  if (state === "no_invoice") {
    return <EmptyState icon="briefcase" title={t("invoices.none")} body={t("invoices.noneBody")} />;
  }
  if (state === "offline") return <OfflineBanner onRetry={onRetry} />;
  if (state === "failed") {
    return <ErrorState title={t("invoices.loadFailed")} onRetry={onRetry} />;
  }
  return <LoadingState label={t("invoices.loading")} />;
}

function JobInvoice({
  businessId,
  jobId,
  canUndo,
}: {
  businessId: string;
  jobId: string;
  canUndo: boolean;
}) {
  const { online, view, readAgain } = useInvoice(businessId, jobId);
  if (view.state !== "ready") return <NotReady state={view.state} onRetry={readAgain} />;
  const { state: _, isStale, ...parts } = view;
  return (
    <>
      {online ? null : <OfflineBanner onRetry={readAgain} />}
      {online && isStale ? (
        <Banner
          type="warning"
          title={t("jobs.stale")}
          body={t("invoices.staleBody")}
          action={{ label: t("ui.error.retry"), onPress: readAgain }}
        />
      ) : null}
      <InvoiceScreen businessId={businessId} canUndo={canUndo} online={online} {...parts} />
    </>
  );
}
