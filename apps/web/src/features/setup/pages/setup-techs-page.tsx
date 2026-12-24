// `/setup/techs`, setup step 4 (B472, design v4/onboarding/web-setup-4-techs-and-share). Thin: the state is
// `use-setup-techs.ts`.
import { shareOf } from "@jovi/shared";
import { Navigate, useSearch } from "@tanstack/react-router";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { ErrorState, LoadingState } from "../../ui";
import { SetupPage } from "../components/SetupPage";
import { SplitPreview } from "../components/SplitPreview";
import { TechsForm } from "../components/TechsForm";
import { type SetupTechsState, useSetupTechs } from "../hooks/use-setup-techs";
import { type SetupSearch, setupBusiness } from "../setup-steps";

function Body({ state }: { state: SetupTechsState }) {
  if (state.state === "loading") return <LoadingState />;
  if (state.state === "failed") return <ErrorState onRetry={state.retry} />;
  return <TechsForm state={state} />;
}

function TechsStep({ businessId }: { businessId: string }) {
  const state = useSetupTechs(businessId);
  const isReady = state.state === "ready";
  const percent = state.isAlone ? null : (shareOf(state.typed) ?? state.saved);
  return (
    <SetupPage
      step={4}
      title={t("setUpTechs.title")}
      subtitle={t("setUpTechs.subtitle")}
      previewTitle={t("setUpTechs.preview")}
      // Never an example of a share that wasn't read.
      preview={isReady ? <SplitPreview percent={percent} /> : null}
      error={state.error}
      busy={state.busy}
      isOff={!isReady}
      onContinue={state.save}
      onBack={state.back}
      onFinishLater={state.finishLater}
    >
      <Body state={state} />
    </SetupPage>
  );
}

export function SetupTechsPage() {
  const wanted = (useSearch({ strict: false }) as SetupSearch).businessId;
  // Display only: the API checks every call.
  const businessId = setupBusiness(useBusinesses(), wanted, "business.manage", "team.manage");
  if (businessId === null) return <Navigate to="/" replace />;
  // A key, so one business's share never saves into another.
  return <TechsStep key={businessId} businessId={businessId} />;
}
