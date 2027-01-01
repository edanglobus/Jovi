// `/setup/job-types`, setup step 3 (B285, B322). Thin: the steps are `job-types-steps.ts`, the state
// `use-setup-job-types.ts`. The business is the search's (or the only one) with `business.manage` (B291).
import { tradePacks } from "@jovi/shared";
import { Navigate, useSearch } from "@tanstack/react-router";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { useIsNewLook } from "../../new-look";
import { ErrorState, LoadingState } from "../../ui";
import { JobTypeRows } from "../components/JobTypeRows";
import { NewJobPreview } from "../components/NewJobPreview";
import { SetupPage } from "../components/SetupPage";
import { type SetupJobTypesState, useSetupJobTypes } from "../hooks/use-setup-job-types";
import { type SetupSearch, setupBusiness } from "../setup-steps";

/** What step 2 has to say. */
function Notes({ state }: { state: SetupJobTypesState }) {
  const notes = [
    ...(state.logo === "missing" ? [t("setUpJobTypes.logoNotSaved")] : []),
    ...(state.logo === "unsure" ? [t("setUpJobTypes.logoUnsure")] : []),
    ...(state.savedPack
      ? [t("setUpJobTypes.savedBefore", { trade: tradePacks[state.savedPack].name })]
      : []),
  ];
  return notes.map((note) => (
    <p key={note} role="status" className="setup-note">
      {note}
    </p>
  ));
}

function Body({ state }: { state: SetupJobTypesState }) {
  if (state.state === "loading") return <LoadingState />;
  if (state.state === "failed") return <ErrorState onRetry={state.retry} />;
  return <JobTypeRows state={state} />;
}

function JobTypesStep({ businessId }: { businessId: string }) {
  const state = useSetupJobTypes(businessId);
  const isNewLook = useIsNewLook();
  return (
    <SetupPage
      step={3}
      title={t("setUpJobTypes.title")}
      subtitle={t(isNewLook ? "setUpJobTypes.subtitleShort" : "setUpJobTypes.subtitle")}
      previewTitle={t("setUpJobTypes.preview")}
      preview={<NewJobPreview rows={state.rows} touchedKey={state.touchedKey} />}
      error={state.error}
      busy={state.busy}
      isOff={state.state !== "ready"}
      onContinue={state.save}
      onBack={state.back}
      onFinishLater={state.finishLater}
    >
      <Notes state={state} />
      <Body state={state} />
    </SetupPage>
  );
}

export function SetupJobTypesPage() {
  const wanted = (useSearch({ strict: false }) as SetupSearch).businessId;
  // Display only: the API checks every call.
  const businessId = setupBusiness(useBusinesses(), wanted, "business.manage");
  if (businessId === null) return <Navigate to="/" replace />;
  // A key, so one business's rows never save into another.
  return <JobTypesStep key={businessId} businessId={businessId} />;
}
