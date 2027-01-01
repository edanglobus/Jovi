import { isUuid } from "@jovi/shared";
import { useParams, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import {
  Banner,
  EmptyState,
  ErrorState,
  LoadingState,
  OfflineBanner,
  pageBusiness,
} from "../../ui";
import { CreateInvoice } from "../components/CreateInvoice";
import { InvoiceScreen } from "../components/InvoiceScreen";
import { type NotReadyState, useInvoice } from "../hooks/use-invoice";
import type { Arrived } from "../invoices";
import "../invoices.css";

/** `/jobs/$jobId/invoice`: create, edit, send and follow a job's invoice (B336, B562, light F16). */
export function InvoicePage() {
  const { jobId = "" } = useParams({ strict: false }) as { jobId?: string };
  const businesses = useBusinesses();
  const { business } = useSearch({ strict: false }) as { business?: unknown };
  const businessId = pageBusiness(businesses, business);
  const actions = businessId === null ? [] : (businesses[businessId] ?? []);
  if (businessId === null || !actions.includes("job.close")) {
    return (
      <EmptyState icon="user" title={t("invoices.noAccess")} body={t("invoices.noAccessBody")} />
    );
  }
  if (!isUuid(jobId)) return <NoJob />;
  return (
    // Another job or business starts from nothing: no version, text, check or answer moves over.
    <JobInvoice
      key={`${businessId} ${jobId}`}
      businessId={businessId}
      jobId={jobId}
      canSeeCustomer={actions.includes("customer.view")}
      canEditCustomer={actions.includes("customer.edit")}
      canUndo={actions.includes("job.change_amount_after_close")}
    />
  );
}

const NoJob = () => (
  <EmptyState icon="briefcase" title={t("invoices.noJob")} body={t("invoices.noJobBody")} />
);

function NotReady({ state, onRetry }: { state: NotReadyState; onRetry: () => void }) {
  if (state === "no_job") return <NoJob />;
  if (state === "offline") return <OfflineBanner onRetry={onRetry} />;
  if (state === "failed") {
    return <ErrorState isPage title={t("invoices.loadFailed")} onRetry={onRetry} />;
  }
  return <LoadingState label={t("invoices.loading")} />;
}

function JobInvoice({
  businessId,
  jobId,
  canSeeCustomer,
  canEditCustomer,
  canUndo,
}: {
  businessId: string;
  jobId: string;
  canSeeCustomer: boolean;
  canEditCustomer: boolean;
  canUndo: boolean;
}) {
  const { online, view, readAgain } = useInvoice(businessId, jobId, canSeeCustomer);
  /** An action here brings the other screen: it takes the focus and says how that went. */
  const [arrived, setArrived] = useState<Arrived | null>(null);
  if (view.state !== "ready" && view.state !== "no_invoice")
    return <NotReady state={view.state} onRetry={readAgain} />;
  return (
    <>
      {online ? null : <OfflineBanner onRetry={readAgain} />}
      {online && view.isStale ? (
        <Banner
          type="warning"
          title={t("jobs.stale")}
          body={view.state === "ready" ? t("invoices.staleBody") : ""}
          action={{ label: t("ui.error.retry"), onPress: readAgain }}
        />
      ) : null}
      {view.state === "ready" ? (
        <InvoiceScreen
          businessId={businessId}
          job={view.job}
          held={view.held}
          current={view.current}
          timeZone={view.timeZone}
          email={view.email}
          canSeeCustomer={canSeeCustomer}
          canEditCustomer={canEditCustomer}
          canUndo={canUndo}
          online={online}
          arrived={arrived}
          onArrive={setArrived}
        />
      ) : (
        <CreateInvoice
          businessId={businessId}
          job={view.job}
          canSeeCustomer={canSeeCustomer}
          online={online}
          arrived={arrived}
          onArrive={setArrived}
        />
      )}
    </>
  );
}
