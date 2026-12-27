// The job beside the table in the shared side panel (B374, design/v4/side-panel): who it is, what
// needs the owner now, details, money and history. Forms open in its place.
import { businessClock, type JobDetail, type JobListItem, receiptView } from "@jovi/shared";
import {
  Badge,
  Button,
  Drawer,
  type DrawerAction,
  type DrawerProps,
  EmptyState,
} from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { ContactLinks, LoadingState, useNow } from "../../ui";
import { freeToSend, type PanelTech, panelTechs } from "../assign";
import { cancelLine } from "../cancel";
import { type FooterButton, panelFooter } from "../footer";
import { panelFacts, panelTitle } from "../head";
import type { CancelView } from "../hooks/use-cancel";
import type { ChooseTechView } from "../hooks/use-choose-tech";
import type { CloseJobView } from "../hooks/use-close-job";
import type { ClosePhotoView } from "../hooks/use-close-photo";
import type { CorrectionView } from "../hooks/use-correction";
import type { EditJobView } from "../hooks/use-edit-job";
import { isRefused, type JobDetailView } from "../hooks/use-job-detail";
import type { ShareView } from "../hooks/use-job-share";
import type { ResendView } from "../hooks/use-resend";
import type { SendFreeView } from "../hooks/use-send-free";
import { jobTitle } from "../jobs";
import { headStatus } from "../table";
import { CancelDialog } from "./CancelDialog";
import { CloseJobFooter, CloseJobForm } from "./CloseJob";
import { ClosePhotoCard } from "./ClosePhotoCard";
import { CorrectionCards, CorrectionFooter } from "./CorrectionCards";
import { EditBusyCheck, EditJobFooter, EditJobForm } from "./EditJob";
import { EmailsPart } from "./EmailsPart";
import { ImportedJob } from "./ImportedJob";
import { JobDetails } from "./JobDetails";
import { JobHistory } from "./JobHistory";
import { JobMoney } from "./JobMoney";
import { JobTech, MoveCheck } from "./JobTech";
import { NextTimePart } from "./NextTimePart";
import { NotToldPart } from "./NotToldPart";
import { PanelBanners } from "./PanelBanners";
import { PartsConfirmDialog } from "./PartsConfirmDialog";
import { PhotoOverlay } from "./PhotoOverlay";
import { ReceiptPart } from "./ReceiptPart";
import { ResendFooter, ResendForm } from "./ResendTechs";
import { ShareFooter } from "./ShareCards";
import { ThanksPart } from "./ThanksPart";
import { TechBusyCheck } from "./WhoCanTakeIt";

/** Draws the Estimate and Invoice cards; passed in, as they read by themselves and this drawer has no hooks for it. */
export type DocumentCardsOf = (job: JobDetail) => ReactNode;

/** Whose job it is, and what the person may do there: for its receipt and its note for next time. */
export type ReceiptOf = { businessId: string; actions: readonly string[] };

export type JobDrawerProps = {
  detail: JobDetailView;
  /** The owner's amount correction of a done job (B240). */
  correction: CorrectionView;
  /** An open job's tech share and its change (B296); none without `team.manage`. */
  share?: ShareView | undefined;
  /** Who can take it, Send and Resend show only with `job.assign` (display only). */
  canAssign?: boolean;
  resend?: ResendView | undefined;
  choose?: ChooseTechView | undefined;
  sendFree?: SendFreeView | undefined;
  /** B227: Cancel job shows only with `job.cancel` (display only; the API decides). */
  canCancel?: boolean;
  cancel?: CancelView | undefined;
  /** B273: Edit job shows only with `job.create` (display only; the API decides). */
  edit?: EditJobView | undefined;
  /** B321: Close the job shows only with `job.close` (display only; the API decides). */
  close?: CloseJobView | undefined;
  /** B314: a done job's photo under Money, and its full size overlay. */
  closePhoto?: ClosePhotoView | undefined;
  /** B717: sends a done job's receipt; the open business's actions, for display only. */
  receiptOf?: ReceiptOf | undefined;
  /** B334, B336: the Estimate and Invoice cards of a job; none without `job.close`. */
  documents?: DocumentCardsOf | undefined;
  /** The signed-in person: never sent an offer, and not named as the tech in the cancel dialog. */
  userId?: string | null;
  /** The business's name, for the text that somebody is on the way (B686); null: not read. */
  businessName?: string | null;
  timeZone: string;
  /** The way back to the person it was opened from (B469); none on Jobs. */
  back?: { label: string; onBack: () => void };
  /** Where the focus goes on closing when what opened the panel is gone. */
  returnTo?: () => HTMLElement | null;
  /** The job is of a business that isn't the page's (B708); `name` null: not read. */
  otherBusiness?: { id: string; name: string | null } | undefined;
  /** Opened from its customer: Details don't link to them, Back does that. */
  isFromCustomer?: boolean;
  onClose: () => void;
};

type OpenJob = JobDrawerProps & { job: JobListItem };

export function JobDrawer({ job, ...props }: JobDrawerProps & { job: JobListItem | undefined }) {
  if (!job) return null;
  return <OpenJobPanel {...props} job={job} />;
}

/** The techs in words and who Send asks, from the free techs and the job's own lists. */
function techsOf({ detail, choose, sendFree, userId = null }: OpenJob, now: Date) {
  const nobody: { techs: PanelTech[]; toSend: string[] } = { techs: [], toSend: [] };
  if (detail.state !== "ready" || choose?.list.state !== "ready") return nobody;
  const { free } = choose.list;
  const declined = detail.job.declinedTechIds;
  const refused = sendFree?.refused ?? [];
  const offered = detail.job.openOffers.map((offer) => offer.techId);
  return {
    techs: panelTechs({ free, now, offered, declined, refused }),
    toSend: freeToSend(free.techs, { callerId: userId, declined, refused }),
  };
}

/** The footer's buttons by the detail's status; none while the details load or failed. */
function footerProps(props: OpenJob, toSend: string[], sending: boolean) {
  const { detail, correction, share, resend, sendFree, cancel, edit, close } = props;
  // An imported job is what the file said: nothing on it can be changed.
  if (detail.state !== "ready" || detail.job.imported) return {};
  if (share?.change) return { footer: <ShareFooter change={share.change} /> };
  const { status } = detail.job;
  const { main, others } = panelFooter({
    status,
    canAssign: props.canAssign ?? false,
    canCancel: cancel !== undefined && (props.canCancel ?? false),
    canEdit: edit?.shown(status) ?? false,
    canCorrect: correction.shown,
    ...(close?.rights ?? { canClose: false, canSeeAll: false }),
    freeTechs: toSend.length,
  });
  const buttons: Record<FooterButton, DrawerAction> = {
    send: {
      label: t("jobs.send.free", { count: toSend.length }),
      onSelect: () => sendFree?.onSend(toSend),
      disabled: sending,
    },
    resend: { label: t("jobs.offers.resend"), onSelect: () => resend?.onOpen() },
    close: { label: t("jobs.close.title"), onSelect: () => close?.onOpen() },
    cancel: { label: t("jobs.cancel.open"), onSelect: () => cancel?.onOpen(), destructive: true },
    edit: { label: t("jobs.edit.open"), onSelect: () => edit?.onOpen() },
    correct: {
      label: t("jobs.correct.title"),
      onSelect: () => correction.shown && correction.onOpen(),
    },
  };
  return {
    main: main ? buttons[main] : undefined,
    actions: others.map((one) => buttons[one]),
    moreLabel: t("jobs.panel.more"),
  };
}

type FormView = Pick<DrawerProps, "subject" | "title" | "back" | "footer" | "children">;

/** The form open in the job's place; null while the job itself shows. Of a refused job only a close stays. */
function openForm(props: OpenJob, now: Date): FormView | null {
  const { job, detail, edit, resend, correction, close, timeZone, userId = null } = props;
  const ready = detail.state === "ready" ? detail.job : null;
  const refused = isRefused(detail);
  const toJob = refused
    ? t("jobs.close.back")
    : t("jobs.rowTitle", { type: panelTitle(job, ready), number: job.number });
  if (edit?.open) {
    return {
      subject: `${job.id} edit`,
      title: t("jobs.edit.title", { number: job.number }),
      footer: <EditJobFooter edit={edit} timeZone={timeZone} />,
      children: <EditJobForm edit={edit} timeZone={timeZone} userId={userId} />,
    };
  }
  if (resend?.open && !refused) {
    const { openOffers = [], declinedTechIds = [] } = ready ?? {};
    const picking = { resend, openOffers, declinedTechIds, userId, now };
    return {
      subject: `${job.id} resend`,
      title: jobTitle(job),
      footer: <ResendFooter {...picking} />,
      children: <ResendForm {...picking} />,
    };
  }
  if (correction.shown && correction.open && !refused) {
    return {
      subject: `${job.id} correction`,
      title: t("jobs.correct.title"),
      back: { label: toJob, onBack: correction.onBack, disabled: correction.saving },
      footer: <CorrectionFooter correction={correction} />,
      children: (
        <div style={{ display: "grid", gap: "var(--space-lg)" }}>
          <CorrectionCards job={job} correction={correction} timeZone={timeZone} />
        </div>
      ),
    };
  }
  if (close?.open) {
    return {
      subject: `${job.id} close`,
      title: t("jobs.close.title"),
      back: { label: toJob, onBack: close.onBack, disabled: close.sending },
      footer: <CloseJobFooter close={close} />,
      children: <CloseJobForm close={close} />,
    };
  }
  return null;
}

/** What the panel says above the job; nothing of a refused one. */
function jobHead({ job, detail, timeZone, otherBusiness, back }: OpenJob, now: Date) {
  if (isRefused(detail)) return { title: t("jobs.linked.failed"), back };
  const ready = detail.state === "ready" ? detail.job : null;
  return {
    title: panelTitle(job, ready),
    back: back && { ...back, here: t("jobs.panel.here", { number: job.number }) },
    eyebrow: <Status job={job} hasNumber={!back} />,
    facts: panelFacts(job, ready, timeZone, now, otherBusiness?.name),
    links: ready?.customer ? <ContactLinks {...ready.customer} /> : null,
  };
}

function OpenJobPanel(props: OpenJob) {
  const { job, detail, choose, edit, close } = props;
  const now = useNow();
  const { techs, toSend } = techsOf(props, now);
  const sending = (choose?.sending ?? false) || (props.sendFree?.sending ?? false);
  const shared = {
    open: true,
    closeLabel: t("ui.close"),
    returnTo: props.returnTo,
    onOpenChange: (open: boolean) => {
      if (open) return;
      if (edit?.open) edit.onCancel();
      props.onClose();
    },
  };
  const form = openForm(props, now);
  return (
    <>
      {/* Both in one place, so it is one panel that knows what opened it, with or without a form. */}
      {form ? (
        <Drawer {...shared} {...form} />
      ) : (
        <Drawer
          {...shared}
          modal={false}
          subject={job.id}
          {...jobHead(props, now)}
          {...footerProps(props, toSend, sending)}
        >
          <Body {...props} techs={techs} sending={sending} now={now} />
        </Drawer>
      )}
      {isRefused(detail) ? null : <JobChecks {...props} />}
      {close?.asking ? (
        <PartsConfirmDialog
          body={close.changed ?? t("jobs.close.partsCostMore")}
          anyway={t("jobs.close.anyway")}
          disabled={!close.canSend}
          onCancel={close.onKeepForm}
          onAnyway={close.onCloseAnyway}
        />
      ) : null}
    </>
  );
}

/** What lies over the panel and says something of the job: its tech, amount, type or photo. */
function JobChecks(props: OpenJob) {
  const { job, detail, correction, choose, cancel, edit, closePhoto, timeZone } = props;
  const { status, techId, techName } = detail.state === "ready" ? detail.job : job;
  return (
    <>
      {choose ? <TechBusyCheck choose={choose} /> : null}
      {choose ? <MoveCheck job={{ techName }} choose={choose} /> : null}
      {edit?.open ? <EditBusyCheck edit={edit} timeZone={timeZone} /> : null}
      <PhotoOverlay job={job} closePhoto={closePhoto} timeZone={timeZone} />
      {correction.shown && correction.partsConfirm !== null ? (
        <PartsConfirmDialog
          body={`${t("jobs.correct.partsBody")} ${correction.partsConfirm}`}
          anyway={t("jobs.correct.saveAnyway")}
          disabled={correction.saving}
          onCancel={correction.onCancelParts}
          onAnyway={correction.onConfirmParts}
        />
      ) : null}
      {cancel ? (
        <CancelDialog
          cancel={cancel}
          line={cancelLine({ status, techId, techName }, props.userId ?? null)}
        />
      ) : null}
    </>
  );
}

/** "Needs a tech · 1039" with its dot, and the urgent mark. The trail back has the number instead. */
function Status({ job, hasNumber }: { job: JobListItem; hasNumber: boolean }) {
  const { words, ...dot } = headStatus(job);
  return (
    <span style={{ display: "flex", flexWrap: "wrap", columnGap: "var(--space-md)" }}>
      <Badge {...dot}>
        {hasNumber ? t("jobs.rowTitle", { type: words, number: job.number }) : words}
      </Badge>{" "}
      {job.imported ? <span>{t("jobs.imported.tag")}</span> : null}{" "}
      {job.urgent ? (
        <span style={{ color: "var(--color-status-danger)", fontWeight: 500 }}>
          {t("jobs.urgent")}
        </span>
      ) : null}
    </span>
  );
}

function Body({
  job,
  detail,
  correction,
  share,
  cancel,
  choose,
  sendFree,
  resend,
  close,
  edit,
  closePhoto,
  receiptOf,
  documents,
  timeZone,
  techs,
  sending,
  now,
  isFromCustomer = false,
  userId = null,
  businessName = null,
}: OpenJob & { techs: PanelTech[]; sending: boolean; now: Date }) {
  if (detail.state === "loading") return <LoadingState label={t("jobs.detail.loading")} />;
  if (detail.state === "error") {
    return (
      <EmptyState
        // Refused: the panel's own title says it didn't open.
        {...(detail.refused
          ? { title: t("jobs.linked.failedBody") }
          : { title: t("jobs.detail.error"), body: t("jobs.detail.errorBody") })}
      >
        <Button size="sm" onClick={detail.onRetry}>
          {t("ui.error.retry")}
        </Button>
      </EmptyState>
    );
  }
  if (detail.job.imported) {
    const today = businessClock(now, timeZone).day;
    return (
      <ImportedJob
        job={detail.job}
        imported={detail.job.imported}
        {...{ timeZone, today, isFromCustomer }}
      />
    );
  }
  const details = <JobDetails job={detail.job} {...{ isFromCustomer, timeZone, now }} />;
  const isDone = detail.job.status === "done";
  const receipt = receiptOf ? receiptView(detail.job, receiptOf.actions, now) : null;
  return (
    <>
      <PanelBanners
        job={detail.job}
        closeNotice={close?.notice}
        correctionNotice={correction.shown ? correction.notice : null}
        editNotice={edit?.notice ?? null}
        {...{ cancel, share, choose, sendFree, resend, timeZone, now }}
      />
      <NotToldPart job={detail.job} userId={userId} businessName={businessName} />
      {detail.job.nextTimeNote && receiptOf ? (
        <NextTimePart
          key={detail.job.nextTimeNote.id}
          {...receiptOf}
          jobId={job.id}
          note={detail.job.nextTimeNote}
          timeZone={timeZone}
        />
      ) : null}
      <JobTech job={detail.job} {...{ choose, techs, sending }} />
      <ThanksPart
        key={`thanks ${job.id}`}
        businessId={receiptOf?.businessId}
        job={detail.job}
        timeZone={timeZone}
      />
      {isDone ? null : details}
      <JobMoney job={job} detail={detail.job} {...{ correction, share, timeZone }} />
      <ClosePhotoCard closePhoto={closePhoto} />
      {receipt && receiptOf ? (
        <ReceiptPart
          // Not the bare id: the document cards beside it have that one.
          key={`receipt ${job.id}`}
          businessId={receiptOf.businessId}
          jobId={job.id}
          {...{ receipt, timeZone }}
        />
      ) : null}
      <EmailsPart job={detail.job} timeZone={timeZone} hasReceiptPart={receipt !== null} />
      {documents?.(detail.job)}
      {isDone ? details : null}
      <JobHistory job={detail.job} timeZone={timeZone} now={now} />
    </>
  );
}
