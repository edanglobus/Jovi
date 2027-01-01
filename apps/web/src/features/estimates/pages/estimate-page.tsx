import { isUuid } from "@jovi/shared";
import { useParams, useSearch } from "@tanstack/react-router";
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
import { EstimateScreen } from "../components/EstimateScreen";
import { type NotReadyState, useJobEstimate } from "../hooks/use-job-estimate";

/** `/jobs/$jobId/estimate`: build, edit and follow a job's estimate (B334, light F16). */
export function EstimatePage() {
  const { jobId = "" } = useParams({ strict: false }) as { jobId?: string };
  const businesses = useBusinesses();
  const { business } = useSearch({ strict: false }) as { business?: unknown };
  const businessId = pageBusiness(businesses, business);
  const actions = businessId === null ? [] : (businesses[businessId] ?? []);
  if (businessId === null || !actions.includes("job.close")) {
    return (
      <EmptyState icon="user" title={t("estimates.noAccess")} body={t("estimates.noAccessBody")} />
    );
  }
  if (!isUuid(jobId)) return <NoJob />;
  return (
    // Another job or business starts from nothing: no text, check or answer moves over.
    <JobEstimate
      key={`${businessId} ${jobId}`}
      businessId={businessId}
      jobId={jobId}
      canSeeCustomer={actions.includes("customer.view")}
      canReadRate={actions.includes("business.manage")}
      canEditCustomer={actions.includes("customer.edit")}
    />
  );
}

const NoJob = () => (
  <EmptyState icon="briefcase" title={t("estimates.noJob")} body={t("estimates.noJobBody")} />
);

function NotReady({ state, onRetry }: { state: NotReadyState; onRetry: () => void }) {
  if (state === "no_job") return <NoJob />;
  if (state === "offline") return <OfflineBanner onRetry={onRetry} />;
  if (state === "failed") {
    return <ErrorState isPage title={t("estimates.loadFailed")} onRetry={onRetry} />;
  }
  return <LoadingState label={t("estimates.loading")} />;
}

function JobEstimate({
  businessId,
  jobId,
  canEditCustomer,
  ...can
}: {
  businessId: string;
  jobId: string;
  canSeeCustomer: boolean;
  canReadRate: boolean;
  canEditCustomer: boolean;
}) {
  const { online, view, readAgain } = useJobEstimate(businessId, jobId, can);
  if (view.state !== "ready") return <NotReady state={view.state} onRetry={readAgain} />;
  return (
    <>
      {online ? null : <OfflineBanner onRetry={readAgain} />}
      {online && view.isStale ? (
        <Banner
          type="warning"
          title={t("jobs.stale")}
          body={t("estimates.staleBody")}
          action={{ label: t("ui.error.retry"), onPress: readAgain }}
        />
      ) : null}
      <EstimateScreen
        businessId={businessId}
        job={view.job}
        held={view.held}
        timeZone={view.timeZone}
        startRate={view.startRate}
        email={view.email}
        online={online}
        canEditCustomer={canEditCustomer}
      />
    </>
  );
}
