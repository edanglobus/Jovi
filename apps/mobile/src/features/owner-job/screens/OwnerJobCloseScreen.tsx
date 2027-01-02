// Close job as the owner (B522): the page a tech closes on, with the tech by name.
// Spec: agent-os/specs/2026-12-26-0500-phone-owner-close
import { firstNameOf, type JobDetail } from "@jovi/shared";
import { NewGroups, SheetPage } from "@jovi/ui";
import { useRouter } from "expo-router";
import { type ComponentType, useState } from "react";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { useCloseInsets } from "../../shell";
import { JobStateNote } from "../components/JobStateNote";
import { useOwnerJob } from "../hooks/use-owner-job";
import { ownerJobStateCard } from "../owner-job";

/** The close page of the tech-job feature, handed in by the route: that feature already reads this one. */
export type ClosePage = ComponentType<{
  businessId: string;
  jobId: string;
  mode: "done";
  number: number;
  /** The job's tax rate (B720), told price and source as they saw them. */
  job: Pick<JobDetail, "quotedPriceCents" | "taxBasisPoints" | "leadSource">;
  /** Null: the person closes their own job. */
  owner: { tech: { techId: string; name: string }; onLeave: () => void } | null;
}>;

export function OwnerJobCloseScreen({
  businessId,
  jobId,
  closePage,
}: {
  businessId: string;
  jobId: string;
  closePage: ClosePage;
}) {
  const router = useRouter();
  const insets = useCloseInsets();
  const isNewLook = useIsNewLook();
  const { state, job, refetch } = useOwnerJob(businessId, jobId);
  // The job as the page opened: a tech who takes over behind it must not get this close (B535).
  const [seen, setSeen] = useState<JobDetail | null>(null);
  const shown = seen ?? job;
  if (!seen && job) setSeen(job);
  const leave = () => {
    refetch();
    router.back();
  };
  if (!shown?.techId) {
    const card = ownerJobStateCard(state === "ready" ? "failed" : state);
    const page = (
      <SheetPage
        title={t("close.title")}
        action={{ label: t("close.cancel"), onPress: leave }}
        {...insets}
      >
        <JobStateNote card={card} onRetry={refetch} />
      </SheetPage>
    );
    return isNewLook ? <NewGroups>{page}</NewGroups> : page;
  }
  // The price and tax are the newest read: only the tech stays as seen.
  return (
    <Page
      job={shown}
      money={job ?? shown}
      techId={shown.techId}
      onLeave={leave}
      closePage={closePage}
    />
  );
}

function Page({
  job,
  money,
  techId,
  onLeave,
  closePage: CloseJob,
}: {
  job: JobDetail;
  money: JobDetail;
  techId: string;
  onLeave: () => void;
  closePage: ClosePage;
}) {
  // Their own job closes in a tech's words, as from the job page.
  const isOwn = techId === useSignedIn()?.userId;
  const tech = { techId, name: firstNameOf(job.techName) || t("close.owner.tech") };
  return (
    <CloseJob
      businessId={job.businessId}
      jobId={job.id}
      mode="done"
      number={job.number}
      job={money}
      owner={isOwn ? null : { tech, onLeave }}
    />
  );
}
