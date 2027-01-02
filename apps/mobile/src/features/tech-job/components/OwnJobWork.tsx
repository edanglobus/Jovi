// The next step on the page of the owner's own job (B903): the same moves, saved moves and questions as on a tech's page.
import type { JobDetail } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { type ReactElement, useEffect } from "react";
import { useSignedIn } from "../../auth";
import { useContactTiles } from "../../job-page";
import type { OwnStep } from "../../owner-job";
import { AlertRow } from "../../shell";
import { jobCloseState } from "../close-outbox";
import { useCloseOutbox } from "../hooks/use-close-outbox";
import { useJobWork } from "../hooks/use-job-work";
import { type CloseMode, closeRoute } from "../routes";
import { furthest, stepNow } from "../step-press";
import { mayClose } from "../work";
import { jobNotes } from "./JobActions";
import { LocationDenied, LocationExplainer } from "./LocationViews";
import { NotToldCard } from "./NotToldCard";
import { StepFooter } from "./StepFooter";

export function OwnJobWork({
  job,
  children,
}: {
  job: JobDetail;
  children: (own: OwnStep) => ReactElement;
}) {
  const { id: jobId, businessId, customer } = job;
  const router = useRouter();
  const client = useQueryClient();
  const { pending, moved, movedTo, moving, moveTo, isSecondPress, location } = useJobWork(
    businessId,
    jobId,
    false,
  );
  const saved = jobCloseState(useCloseOutbox(), jobId);
  const businesses = useSignedIn()?.businesses ?? {};
  const contact = useContactTiles({ phone: customer?.phone, address: customer?.address });
  // The page has its own read of the job, with its times and its history.
  const hasMoved = moved?.kind === "moved" || moved?.kind === "reload";
  useEffect(() => {
    if (hasMoved && !moving) void client.invalidateQueries();
  }, [client, hasMoved, moving]);

  if (location.view?.kind === "explainer") {
    return <LocationExplainer busy={moving} onAnswer={location.explainer} />;
  }
  if (location.view?.kind === "denied") return <LocationDenied onAnswer={location.denied} />;

  const { status, step, customerCanceled } = stepNow({
    status: furthest(job.status, movedTo),
    pending,
    saved,
    mayClose: mayClose(businesses, businessId),
  });
  const notes = jobNotes(moved, saved.showSaved, contact.hasFailed);
  const isNotTold = job.customerNotTold && status === "on_the_way" && !saved.hideClose;
  const close = (mode: CloseMode) => () => router.push(closeRoute(businessId, jobId, mode));
  return children({
    status,
    isWaiting: pending !== null || saved.hideClose,
    onCanceled: customerCanceled ? close("canceled") : null,
    notice: (
      <>
        {pending ? (
          <AlertRow accessible icon="clock" title={pending.title} line={pending.body} />
        ) : null}
        {isNotTold && customer ? (
          <NotToldCard
            customer={{ name: customer.name, phone: customer.phone, email: null }}
            businessName={null}
            onOpen={contact.open}
          />
        ) : null}
      </>
    ),
    footer:
      step || notes.length > 0 ? (
        <StepFooter
          notes={notes}
          step={step}
          moving={moving}
          onStep={(to) => {
            if (to !== "close") moveTo(to);
            else if (!isSecondPress()) close("done")();
          }}
        />
      ) : undefined,
  });
}
