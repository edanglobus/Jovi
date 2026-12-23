// `/setup/business`, setup step 2 of a business that is there (B322), after Back from step 3.
import { Navigate, useNavigate, useSearch } from "@tanstack/react-router";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { ErrorState, LoadingState } from "../../ui";
import { BusinessStep } from "../components/BusinessStep";
import { type SavedBusiness, useReadBusiness, useSavedBusiness } from "../hooks/use-saved-business";
import { type SetupBusinessSearch, setupBusiness } from "../setup-steps";

function SavedStep({ saved }: { saved: SavedBusiness }) {
  const navigate = useNavigate();
  const step = useSavedBusiness(saved);
  return (
    <BusinessStep
      fields={step.fields}
      savedLogo={saved.logo}
      timeZone={saved.details.timeZone}
      error={step.error}
      busy={step.busy}
      onContinue={step.save}
      onFinishLater={() => void navigate({ to: "/" })}
    />
  );
}

function ReadStep({ businessId }: { businessId: string }) {
  const read = useReadBusiness(businessId);
  if (read.data && read.isFetchedAfterMount) return <SavedStep saved={read.data} />;
  // Never empty fields: they would look like nothing was saved.
  return (
    <main className="setup-wait">
      {read.isError && !read.isFetching ? (
        <ErrorState onRetry={() => void read.refetch()} />
      ) : (
        <LoadingState label={t("setUp.loading")} />
      )}
    </main>
  );
}

export function SetupBusinessPage() {
  const wanted = (useSearch({ strict: false }) as SetupBusinessSearch).businessId;
  // Display only: the API checks every call.
  const businessId = setupBusiness(useBusinesses(), wanted, "business.manage");
  // Setup never makes a second business.
  if (businessId === null) return <Navigate to="/" replace />;
  return <ReadStep key={businessId} businessId={businessId} />;
}
