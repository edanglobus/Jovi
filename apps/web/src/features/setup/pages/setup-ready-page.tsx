// `/setup/ready`, after the last setup step (B472, design v4/onboarding/web-setup-ready). Thin: the reads
// and the ways on are `use-setup-ready.ts`.
import { Navigate, useSearch } from "@tanstack/react-router";
import { useMemo } from "react";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { NewJobDrawer } from "../../new-job";
import {
  ErrorState,
  firstNameOf,
  LinkProvider,
  LoadingState,
  RouterLink,
  viewAllBusiness,
} from "../../ui";
import { browserTimeZone } from "../business-steps";
import { ReadyRows } from "../components/ReadyRows";
import { SetupPage } from "../components/SetupPage";
import { TodayPreview } from "../components/TodayPreview";
import { useSetupReady } from "../hooks/use-setup-ready";
import { type SetupReadySearch, setupBusiness } from "../setup-steps";

function Ready({ businessId, isAlone }: { businessId: string; isAlone: boolean }) {
  const businesses = useBusinesses();
  // New job opens in the first business it is given.
  const own = useMemo(
    () => ({ [businessId]: businesses[businessId] ?? [] }),
    [businesses, businessId],
  );
  const ready = useSetupReady(businessId, isAlone);
  const { answers, toToday } = ready;
  const name = firstNameOf(ready.name);
  const today = t("setUpReady.today");
  const canCreate = own[businessId]?.includes("job.create");
  return (
    <LinkProvider value={RouterLink}>
      <SetupPage
        title={name ? t("setUpReady.titleName", { name }) : t("setUpReady.title")}
        subtitle={t("setUpReady.subtitle")}
        previewTitle={t("setUpReady.preview")}
        preview={
          <TodayPreview
            timeZone={answers?.business.timeZone ?? browserTimeZone() ?? "UTC"}
            isInvited={(answers?.invited.length ?? 0) > 0}
          />
        }
        {...(canCreate
          ? {
              mainLabel: t("setUpReady.firstJob"),
              onContinue: ready.openNewJob,
              other: { label: today, onPress: toToday },
            }
          : { mainLabel: today, onContinue: toToday })}
      >
        {answers ? (
          <ReadyRows
            answers={answers}
            trade={ready.trade}
            // As Settings picks the one it shows.
            canEdit={viewAllBusiness(businesses, "business.manage") === businessId}
          />
        ) : ready.hasFailed ? (
          <ErrorState onRetry={ready.retry} />
        ) : (
          <LoadingState />
        )}
      </SetupPage>
      {ready.isNewJobOpen ? (
        <NewJobDrawer
          businesses={own}
          onClose={ready.closeNewJob}
          // Only a form that goes before its answer is late: here Ready went too, with no page to say
          // it. A job that was not made keeps its draft (B519).
          onLate={() => undefined}
        />
      ) : null}
    </LinkProvider>
  );
}

export function SetupReadyPage() {
  const { businessId: wanted, alone } = useSearch({ strict: false }) as SetupReadySearch;
  // Display only: the API checks every call.
  const businessId = setupBusiness(useBusinesses(), wanted, "business.manage", "team.manage");
  if (businessId === null) return <Navigate to="/" replace />;
  return <Ready key={businessId} businessId={businessId} isAlone={alone === true} />;
}
