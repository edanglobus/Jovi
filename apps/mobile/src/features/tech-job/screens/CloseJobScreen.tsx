// Close the job (F4, B353): the form on one page, then what the API split; saved on the phone when
// there is no network (B28). With `owner` a business owner closes a tech's job (B522), in their words.
// Specs: agent-os/specs/2026-12-22-0900-ux-review, 2026-12-14-1620-close-job-screens,
// 2026-12-14-2020-tech-offline, 2026-12-21-0230-close-photo, 2026-12-26-0500-phone-owner-close
import { seesOwnOnly } from "@jovi/shared";
import { NewGroups } from "@jovi/ui";
import { useRouter } from "expo-router";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { closedSummary } from "../close-send";
import { Closed, OwnerClosed, Saved } from "../components/CloseEnd";
import { CloseForm } from "../components/CloseForm";
import { useBusinessName } from "../hooks/use-business-name";
import { type PageJob, useClosePage } from "../hooks/use-close-page";
import { whoseJob } from "../not-paid";
import { ownerClosedLines, type SeenTech } from "../owner-split";
import type { CloseMode } from "../routes";
import { CloseOwnJob } from "./CloseOwnJob";

type Props = {
  businessId: string;
  jobId: string;
  mode: CloseMode;
  /** The job's number, when opened from another page than the job page, which holds it. */
  number?: number | null;
  /** Its tax rate and told price, the same way (B720); not given: read here. */
  job?: PageJob;
  owner?: { tech: SeenTech; onLeave: () => void } | null;
};

/** The two looks stand side by side until B920 (ADR 0028). */
export function CloseJobScreen(props: Props) {
  const { mode, owner, businessId } = props;
  const isNewLook = useIsNewLook();
  const businesses = useSignedIn()?.businesses ?? {};
  const businessName = useBusinessName(businessId);
  const shared = {
    // Only a person in several businesses needs to know whose job it is.
    businessName: Object.keys(businesses).length > 1 ? businessName : null,
    hasShare: seesOwnOnly(businesses[businessId] ?? []),
  };
  if (isNewLook && mode === "done" && !owner) {
    const { jobId, number = null, job } = props;
    return (
      <NewGroups>
        <CloseOwnJob {...shared} {...{ businessId, jobId, number, job }} />
      </NewGroups>
    );
  }
  const page = <CloseOnPage {...props} {...shared} />;
  return isNewLook ? <NewGroups>{page}</NewGroups> : page;
}

function CloseOnPage({
  businessId,
  jobId,
  mode,
  number = null,
  job,
  owner = null,
  businessName,
  hasShare,
}: Props & { businessName: string | null; hasShare: boolean }) {
  const router = useRouter();
  const open = useClosePage(businessId, jobId, mode, owner?.tech ?? null, job);
  const page = { ...open, number: number ?? open.number };
  const whose = whoseJob(owner?.tech.name ?? null, hasShare);
  const leave = owner?.onLeave ?? (() => router.dismissTo("/today"));

  if (page.outcome?.kind === "closed") {
    const { close } = page.outcome;
    return owner && close.money ? (
      <OwnerClosed lines={ownerClosedLines(close, owner.tech.name)} onDone={leave} />
    ) : (
      <Closed
        summary={closedSummary(close)}
        jobName={page.jobName}
        number={page.number}
        whose={whose}
        onDone={leave}
      />
    );
  }
  // Saved with no network, or opened again while it waits: no second close can start (F15).
  if (page.savedBody) {
    return (
      <Saved
        body={page.savedBody}
        view={page.preview.view}
        number={page.number}
        whose={whose}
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
      businessName={businessName}
      whose={whose}
      onBack={owner?.onLeave ?? (() => router.back())}
    />
  );
}
