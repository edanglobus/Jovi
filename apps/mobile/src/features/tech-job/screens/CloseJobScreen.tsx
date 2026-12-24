// Close the job (F4, B353): the form on one page, then what the API split; saved on the phone when
// there is no network (B28). Specs: agent-os/specs/2026-12-22-0900-ux-review,
// 2026-12-14-1620-close-job-screens, 2026-12-14-2020-tech-offline, 2026-12-21-0230-close-photo
import { useRouter } from "expo-router";
import { closedSummary } from "../close-send";
import { Closed, Saved } from "../components/CloseEnd";
import { CloseForm } from "../components/CloseForm";
import { useBusinessName } from "../hooks/use-business-name";
import { useClosePage } from "../hooks/use-close-page";
import type { CloseMode } from "../routes";

export function CloseJobScreen({
  businessId,
  jobId,
  mode,
}: {
  businessId: string;
  jobId: string;
  mode: CloseMode;
}) {
  const router = useRouter();
  const page = useClosePage(businessId, jobId, mode);
  const businessName = useBusinessName(businessId);
  const toToday = () => router.dismissTo("/today");

  if (page.outcome?.kind === "closed") {
    return (
      <Closed summary={closedSummary(page.outcome.close)} number={page.number} onDone={toToday} />
    );
  }
  // Saved with no network, or opened again while it waits: no second close can start (F15).
  if (page.savedBody) return <Saved body={page.savedBody} onDone={toToday} />;
  return (
    <CloseForm page={page} mode={mode} businessName={businessName} onBack={() => router.back()} />
  );
}
