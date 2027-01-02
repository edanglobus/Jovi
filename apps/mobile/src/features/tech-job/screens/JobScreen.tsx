// The tech's job page (B378, design/v4/ux-review/phone-tech-job.png): the steps, what to know, where, and
// one next step fixed at the bottom. A move saved offline shows a notice and the next step from its
// status (B94). A job the owner canceled shows the canceled view (B244).
import { isGoneCode } from "@jovi/shared";
import { DetailPage, GroupCard, ListRow } from "@jovi/ui";
import { router, useRouter } from "expo-router";
import { type ReactElement, useState } from "react";
import { Linking } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { EstimateCard } from "../../estimates";
import { openDirections } from "../../map-apps";
import { NextTimeCard } from "../../next-time-note";
import { OwnerJobScreen } from "../../owner-job";
import { AlertRow, usePageBack } from "../../shell";
import { changeTechRoute } from "../../who-takes-it";
import { askCanceled } from "../canceled";
import { jobCloseState } from "../close-outbox";
import { CanceledJob } from "../components/CanceledJob";
import { JobActions, JobFooter, jobNotes } from "../components/JobActions";
import { JobDetails } from "../components/JobDetails";
import { JobHead } from "../components/JobHead";
import { JobWhere } from "../components/JobWhere";
import { LocationDenied, LocationExplainer } from "../components/LocationViews";
import { Message } from "../components/Message";
import { NotToldCard } from "../components/NotToldCard";
import { OwnJobWork } from "../components/OwnJobWork";
import { StateView } from "../components/StateView";
import { TechJobPage } from "../components/TechJobPage";
import { useBusinessName } from "../hooks/use-business-name";
import { useCanceledJob } from "../hooks/use-canceled-job";
import { useCloseOutbox } from "../hooks/use-close-outbox";
import { useJobWork } from "../hooks/use-job-work";
import { closeRoute, handBackRoute } from "../routes";
import { screenState } from "../screen-state";
import { phoneZone } from "../when";
import { jobButtons, mayClose, type NextStep } from "../work";

type Props = { businessId: string; jobId: string };

const own = { Work: OwnJobWork, Offline: OfflineJob };

/** The owner's page of any open job, with the steps of the ones they do themselves (B903). */
export function OwnerJobPage(props: Props) {
  return <OwnerJobScreen {...props} own={own} />;
}

/** In the new look an owner has one page for every job, their own too (ADR 0028). */
export function JobScreen(props: Props) {
  const actions = useSignedIn()?.businesses[props.businessId] ?? [];
  const isOwner = actions.includes("job.view_all") && actions.includes("team.manage");
  return useIsNewLook() && isOwner ? <OwnerJobPage {...props} /> : <TechJob {...props} />;
}

/** The owner's reads need a connection; the copy a tech works from is on this phone. */
function OfflineJob({ children, ...job }: Props & { children: ReactElement }) {
  const { work, errorCode } = useJobWork(job.businessId, job.jobId);
  return work.data && !isGoneCode(errorCode) ? <TechJob {...job} /> : children;
}

function TechJob({ businessId, jobId }: Props) {
  const isNewLook = useIsNewLook();
  const { work, pending, errorCode, moveTo, isSecondPress, moving, moved, location } = useJobWork(
    businessId,
    jobId,
  );
  const [linkFailed, setLinkFailed] = useState(false);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const back = usePageBack({ label: t("tabs.today"), href: "/today" });
  const businesses = useSignedIn()?.businesses ?? {};
  const closer = mayClose(businesses, businessId);
  const businessName = useBusinessName(businessId);
  const saved = jobCloseState(useCloseOutbox(), jobId);
  // "gone" comes before held data: a 404 must not leave the address and phone on screen (8.6).
  const state = screenState({
    isPending: work.isPending,
    hasData: work.data !== undefined,
    errorCode,
  });
  if (state === "gone") return <Gone ask={askCanceled(errorCode, businessId, jobId)} />;
  if (state !== "ready" || !work.data) {
    return (
      <StateView
        state={state === "ready" ? "loading" : state}
        onRetry={() => void work.refetch()}
      />
    );
  }

  // Asked on "On the way" (B87): the views stand in place of the job until answered, and only
  // while the job is ready (a 404 or 403 above wins).
  if (location.view?.kind === "explainer") {
    return <LocationExplainer busy={moving} onAnswer={location.explainer} />;
  }
  if (location.view?.kind === "denied") return <LocationDenied onAnswer={location.denied} />;

  // No app for the link (no maps or dialer): say so instead of failing quietly (errors.md).
  const open = (url: string) => {
    setLinkFailed(false);
    Linking.openURL(url).catch(() => setLinkFailed(true));
  };
  const { job, customer, customerNotTold } = work.data;
  const directions = () => {
    setLinkFailed(false);
    void openDirections(job.address, () => setLinkFailed(true));
  };
  // A saved move is where the tech is: its status sets the steps and the next step.
  const status = pending?.status ?? job.status;
  // Close needs job.close; without it the arrived job shows no button (the API decides).
  // Give job back needs the server, so it hides while a move of this job waits (B115).
  const { step, customerCanceled, handBack } = jobButtons(
    status,
    closer,
    saved.hideClose,
    pending !== null,
  );
  // As Give job back, it needs the server: not while a move or a close waits.
  const changeTech = changeTechRoute(job, businessId, businesses);
  const onChangeTech = changeTechPress([pending !== null, saved.hideClose], changeTech);
  const notes = jobNotes(moved, saved.showSaved, linkFailed);
  const onStep = (to: NextStep["to"]) => {
    if (to !== "close") moveTo(to);
    else if (!isSecondPress()) router.push(closeRoute(businessId, jobId, "done"));
  };
  const actions = {
    customerCanceled,
    handBack,
    isOffice: changeTech !== null,
    onChangeTech,
    onCanceled: () => router.push(closeRoute(businessId, jobId, "canceled")),
    onHandBack: () => router.push(handBackRoute(businessId, jobId)),
  };
  // A saved move or close is newer than the answer: then nobody is on the way any more.
  const isNotTold = Boolean(customerNotTold) && status === "on_the_way" && !saved.hideClose;
  if (isNewLook) {
    return (
      <TechJobPage
        work={work.data}
        status={status}
        pending={pending}
        isNotTold={isNotTold}
        businessName={businessName}
        hasBusinesses={Object.keys(businesses).length > 1}
        footer={{ notes, step, moving, onStep }}
        actions={actions}
        onNoteRemoved={() => void work.refetch()}
      />
    );
  }
  return (
    <DetailPage
      title={t("techJob.number", { number: job.number })}
      onBack={back.onPress}
      backLabel={back.label}
      insets={insets}
      footer={
        step || notes.length > 0 ? (
          <JobFooter notes={notes} step={step} moving={moving} onStep={onStep} />
        ) : undefined
      }
    >
      {pending ? (
        <AlertRow accessible icon="clock" title={pending.title} line={pending.body} />
      ) : null}
      <JobHead work={work.data} status={status} />
      {isNotTold ? (
        <NotToldCard customer={customer} businessName={businessName} onOpen={open} />
      ) : null}
      <JobWhere work={work.data} onOpen={open} onDirections={directions} />
      <NextTimeCard
        businessId={businessId}
        note={work.data.nextTimeNote}
        timeZone={phoneZone().timeZone}
        onRemoved={() => void work.refetch()}
      />
      <JobDetails work={work.data} />
      <WhoseJob name={businessName} businesses={Object.keys(businesses).length} />
      <EstimateCard businessId={businessId} jobId={jobId} status={status} />
      <JobActions {...actions} />
    </DetailPage>
  );
}

/** Only a person in several businesses needs to know whose job it is. */
function WhoseJob({ name, businesses }: { name: string | null; businesses: number }) {
  if (!name || businesses < 2) return null;
  return (
    <GroupCard>
      <ListRow title={name} avatar={name} />
    </GroupCard>
  );
}

/** Null: no Change tech button. */
const changeTechPress = (waits: boolean[], route: ReturnType<typeof changeTechRoute>) =>
  route && !waits.includes(true) ? () => router.push(route) : null;

/** A not_found may be a job the owner canceled: ask once, then show it or the old message. */
function Gone({ ask }: { ask: Parameters<typeof useCanceledJob>[0] }) {
  const canceled = useCanceledJob(ask);
  if (canceled.isPending) return <StateView state="loading" onRetry={() => undefined} />;
  if (canceled.outcome?.kind === "canceled") return <CanceledJob job={canceled.outcome.job} />;
  return <Message title={t("techJob.noJob")} />;
}
