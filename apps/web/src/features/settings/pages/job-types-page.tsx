// Settings, Job types (B475): what the business offers, its usual prices and tech shares.
import { useId } from "react";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { ErrorState, LoadingState } from "../../ui";
import { JobTypePanel } from "../components/JobTypePanel";
import { JobTypesTable } from "../components/JobTypesTable";
import { SettingsHeader } from "../components/SettingsHeader";
import { useJobTypePanel } from "../hooks/use-job-type-panel";
import { useJobTypes } from "../hooks/use-job-types";
import "../job-types.css";
import { settingsBusiness } from "../settings-tabs";
import { AccountPage } from "./account-page";

export function JobTypesPage() {
  const businesses = useBusinesses();
  const businessId = settingsBusiness(businesses);
  if (!businessId) return <AccountPage />;
  return (
    <>
      <SettingsHeader picked="jobTypes" />
      <JobTypes
        key={businessId}
        businessId={businessId}
        seesShare={businesses[businessId]?.includes("team.manage") ?? false}
      />
    </>
  );
}

function JobTypes({ businessId, seesShare }: { businessId: string; seesShare: boolean }) {
  const addButtonId = useId();
  const reads = useJobTypes(businessId, seesShare);
  const state = useJobTypePanel(businessId, seesShare, reads, () =>
    document.getElementById(addButtonId)?.focus(),
  );
  const { jobTypes } = reads;
  if (!jobTypes) {
    return reads.failed ? (
      <ErrorState title={t("settings.jobTypes.loadFailed")} onRetry={reads.retry} />
    ) : (
      <LoadingState label={t("settings.jobTypes.loading")} />
    );
  }
  return (
    <>
      <JobTypesTable
        jobTypes={jobTypes}
        reads={reads}
        seesShare={seesShare}
        openKey={state.isOpen ? state.panel?.saved.jobType?.key : undefined}
        addButtonId={addButtonId}
        onAdd={state.add}
        onOpen={state.open}
      />
      <JobTypePanel state={state} reads={reads} seesShare={seesShare} />
    </>
  );
}
