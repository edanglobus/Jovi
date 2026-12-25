// Close the job (F4, B353): the form on one page, then what the API split; saved on the phone when
// there is no network (B28). With `owner` a business owner closes a tech's job (B522), in their words.
// Specs: agent-os/specs/2026-12-22-0900-ux-review, 2026-12-14-1620-close-job-screens,
// 2026-12-14-2020-tech-offline, 2026-12-21-0230-close-photo, 2026-12-26-0500-phone-owner-close
import { useRouter } from "expo-router";
import { t } from "../../../i18n";
import { closedSummary } from "../close-send";
import { Closed, OwnerClosed, Saved } from "../components/CloseEnd";
import { CloseForm } from "../components/CloseForm";
import { useBusinessName } from "../hooks/use-business-name";
import { useClosePage } from "../hooks/use-close-page";
import { ownerClosedLines, type SeenTech } from "../owner-split";
import type { CloseMode } from "../routes";

export function CloseJobScreen({
  businessId,
  jobId,
  mode,
  owner = null,
}: {
  businessId: string;
  jobId: string;
  mode: CloseMode;
  owner?: { tech: SeenTech; number: number; onLeave: () => void } | null;
}) {
  const router = useRouter();
  const page = useClosePage(businessId, jobId, mode, owner?.tech ?? null);
  const businessName = useBusinessName(businessId);
  const leave = owner?.onLeave ?? (() => router.dismissTo("/today"));

  if (page.outcome?.kind === "closed") {
    const { close } = page.outcome;
    return owner ? (
      <OwnerClosed lines={ownerClosedLines(close, owner.tech.name)} onDone={leave} />
    ) : (
      <Closed summary={closedSummary(close)} number={page.number} onDone={leave} />
    );
  }
  // Saved with no network, or opened again while it waits: no second close can start (F15).
  if (page.savedBody) {
    return (
      <Saved body={page.savedBody} {...(owner && { button: t("close.done") })} onDone={leave} />
    );
  }
  return (
    <CloseForm
      page={owner ? { ...page, number: owner.number } : page}
      mode={mode}
      businessName={businessName}
      onBack={owner?.onLeave ?? (() => router.back())}
    />
  );
}
