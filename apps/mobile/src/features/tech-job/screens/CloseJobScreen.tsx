// Close the job (F4, B353): the form on one page, then what the API split; saved on the phone when
// there is no network (B28). With `owner` a business owner closes a tech's job (B522), in their words.
// Specs: agent-os/specs/2026-12-22-0900-ux-review, 2026-12-14-1620-close-job-screens,
// 2026-12-14-2020-tech-offline, 2026-12-21-0230-close-photo, 2026-12-26-0500-phone-owner-close
import { seesOwnOnly } from "@jovi/shared";
import { useRouter } from "expo-router";
import { useSignedIn } from "../../auth";
import { closedSummary } from "../close-send";
import { Closed, OwnerClosed, Saved } from "../components/CloseEnd";
import { CloseForm } from "../components/CloseForm";
import { useBusinessName } from "../hooks/use-business-name";
import { type PageJob, useClosePage } from "../hooks/use-close-page";
import { ownerClosedLines, type SeenTech } from "../owner-split";
import type { CloseMode } from "../routes";

export function CloseJobScreen({
  businessId,
  jobId,
  mode,
  number = null,
  job,
  owner = null,
}: {
  businessId: string;
  jobId: string;
  mode: CloseMode;
  /** The job's number, when opened from another page than the job page, which holds it. */
  number?: number | null;
  /** Its tax rate and told price, the same way (B720); not given: read here. */
  job?: PageJob;
  owner?: { tech: SeenTech; onLeave: () => void } | null;
}) {
  const router = useRouter();
  const open = useClosePage(businessId, jobId, mode, owner?.tech ?? null, job);
  const page = { ...open, number: number ?? open.number };
  const businessName = useBusinessName(businessId);
  const businesses = useSignedIn()?.businesses ?? {};
  const hasShare = seesOwnOnly(businesses[businessId] ?? []);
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
      <Saved
        body={page.savedBody}
        view={page.preview.view}
        number={page.number}
        isOwner={owner !== null}
        hasShare={hasShare}
        state={page.savedState}
        onDone={leave}
      />
    );
  }
  return (
    <CloseForm
      page={page}
      mode={mode}
      businessName={Object.keys(businesses).length > 1 ? businessName : null}
      onBack={owner?.onLeave ?? (() => router.back())}
    />
  );
}
