// The job beside the table in the shared side panel (B374, design/v4/side-panel): who it is, what
// needs the owner now, details, money and history. Forms open in its place.
import {
  businessClock,
  callUrl,
  firstNameOf,
  type JobDetail,
  type JobListItem,
  receiptView,
} from "@jovi/shared";
import {
  Badge,
  Button,
  ClosedCard,
  Drawer,
  type DrawerAction,
  type DrawerProps,
  DrawerSection,
  EmptyState,
} from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { ContactLinks, LoadingState, useNow } from "../../ui";
import { freeToSend, type PanelTech, panelTechs } from "../assign";
import { cancelLine } from "../cancel";
import { editHead, messageLine } from "../edit";
import { panelFooter } from "../footer";
import { panelFacts, panelTitle } from "../head";
import { isRefused } from "../hooks/use-job-detail";
import { jobTitle } from "../jobs";
import { headLine } from "../look";
import { type LookButton, lookFooter, ownStep } from "../look-footer";
import { headStatus } from "../table";
import { CancelDialog } from "./CancelDialog";
import { CloseJobFooter, CloseJobForm } from "./CloseJob";
import { ClosePhotoCard } from "./ClosePhotoCard";
import { CloseQuestion } from "./CloseQuestion";
import { CorrectionCards, CorrectionFooter } from "./CorrectionCards";
import { EditBusyCheck, EditJobFooter, EditJobForm } from "./EditJob";
import { EditJobSheet } from "./EditJobSheet";
import { EmailsPart } from "./EmailsPart";
import { ImportedJob } from "./ImportedJob";
import { JobDetails } from "./JobDetails";
import { JobHistory } from "./JobHistory";
import { JobMoney } from "./JobMoney";
import { type JobTab, jobTabs } from "./JobTabs";
import { JobTech, MoveCheck } from "./JobTech";
import type { JobDrawerProps } from "./job-drawer-props";
import { MarkJobPaid } from "./MarkJobPaid";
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

export type { DocumentCardsOf, JobDrawerProps, ReceiptOf } from "./job-drawer-props";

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
    techs: panelTechs({ free, now, me: userId, offered, declined, refused }),
    toSend: freeToSend(free.techs, { callerId: userId, declined, refused }),
  };
}

/** What only the new look has: the person's own next step, and calling the tech who has the job. */
function lookButtons(
  { ownStep: own }: OpenJob,
  job: JobDetail,
): Record<"step" | "call", DrawerAction> {
  const step = ownStep(job.status);
  const name = job.techName?.trim();
  return {
    step: {
      label: t(step === "on_the_way" ? "dashboard.day.onMyWay" : "dashboard.day.imHere"),
      onSelect: () => step && own?.onStep(job, step),
    },
    call: {
      label: name ? t("jobPage.call", { name: firstNameOf(name) }) : t("jobPage.callTech"),
      href: callUrl(job.techPhone ?? ""),
      icon: "phone",
    },
  };
}

/** The footer's buttons by the detail's status; none while the details load or failed. */
function footerProps(props: OpenJob, toSend: string[], sending: boolean) {
  const { detail, correction, share, resend, sendFree, cancel, edit, close, userId = null } = props;
  // An imported job is what the file said: nothing on it can be changed.
  if (detail.state !== "ready" || detail.job.imported) return {};
  if (share?.change) return { footer: <ShareFooter change={share.change} /> };
  const { status, techId, techPhone } = detail.job;
  const isMine = techId !== null && techId === userId;
  const rights = {
    status,
    canAssign: props.canAssign ?? false,
    canCancel: cancel !== undefined && (props.canCancel ?? false),
    canEdit: edit?.shown(status) ?? false,
    canCorrect: correction.shown,
    canMarkPaid: props.jobPaid?.shown ?? false,
    ...(close?.rights ?? { canClose: false, canSeeAll: false }),
    freeTechs: toSend.length,
  };
  const canStep = props.receiptOf?.actions.includes("job.update_status") ?? false;
  const { main, others } = props.isNewLook
    ? lookFooter({ ...rights, isMine, canStep, canCall: !isMine && Boolean(techPhone) })
    : panelFooter(rights);
  const buttons: Record<LookButton, DrawerAction> = {
    ...lookButtons(props, detail.job),
    send: {
      label: t("jobs.send.free", { count: toSend.length }),
      onSelect: () => sendFree?.onSend(toSend),
      disabled: sending,
    },
    resend: { label: t("jobs.offers.resend"), onSelect: () => resend?.onOpen() },
    close: { label: t("jobs.close.title"), onSelect: () => close?.onOpen() },
    paid: {
      label: t("jobs.button.markPaid"),
      onSelect: () => {
        const { id, techName, customer, notPaid } = detail.job;
        const customerName = customer?.name ?? null;
        if (notPaid) props.jobPaid?.onAsk({ id, techId, techName, customerName, notPaid });
      },
    },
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

type FormView = Pick<
  DrawerProps,
  "subject" | "title" | "facts" | "back" | "isForm" | "footerNote" | "footer" | "children"
>;

/** The form open in the job's place; null while the job itself shows. Of a refused job only a close stays. */
function openForm(props: OpenJob, now: Date): FormView | null {
  const { job, detail, edit, resend, correction, close, timeZone, userId = null } = props;
  const ready = detail.state === "ready" ? detail.job : null;
  const refused = isRefused(detail);
  const toJob = refused
    ? t("jobs.close.back")
    : t("jobs.rowTitle", { type: panelTitle(job, ready), number: job.number });
  if (edit?.open && ready && props.isNewLook) {
    return {
      subject: `${job.id} edit`,
      isForm: true,
      ...editHead(ready),
      footerNote: messageLine(ready, userId),
      footer: <EditJobFooter edit={edit} timeZone={timeZone} />,
      children: <EditJobSheet edit={edit} timeZone={timeZone} />,
    };
  }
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
  if (close?.open && !(props.isNewLook && close.question)) {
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
function jobHead(props: OpenJob, now: Date) {
  const { job, detail, timeZone, otherBusiness, back, isNewLook = false } = props;
  if (isRefused(detail)) return { title: t("jobs.linked.failed"), back };
  const ready = detail.state === "ready" ? detail.job : null;
  return {
    title: panelTitle(job, ready),
    back: back && { ...back, here: t("jobs.panel.here", { number: job.number }) },
    eyebrow: isNewLook ? <Marks job={job} /> : <Status job={job} hasNumber={!back} />,
    facts:
      isNewLook && ready && !ready.imported ? (
        <LookLine {...props} job={ready} now={now} />
      ) : (
        panelFacts(job, ready, timeZone, now, otherBusiness?.name)
      ),
    links: ready?.customer ? <ContactLinks {...ready.customer} isNewLook={isNewLook} /> : null,
  };
}

/** The new look's tabs, once the job is read; an imported one is what its file said, with none. */
function useTabs(
  { isNewLook, ...props }: OpenJob,
  parts: { techs: PanelTech[]; sending: boolean; now: Date },
): DrawerProps["tabs"] {
  const { job, detail } = props;
  const [shown, setShown] = useState<{ jobId: string; tab: JobTab } | null>(null);
  if (!isNewLook || detail.state !== "ready" || detail.job.imported) return undefined;
  return {
    label: t("jobPage.tabs"),
    items: jobTabs({ ...props, ...parts, row: job, job: detail.job }),
    // Each job opens on its first one.
    value: shown?.jobId === job.id ? shown.tab : "job",
    onValueChange: (tab) => {
      // Its Save is in the footer, which every tab has: away from it nothing is being changed.
      if (props.share?.change?.saving === false) props.share.change.onCancel();
      setShown({ jobId: job.id, tab: tab as JobTab });
    },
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
  const tabs = useTabs(props, { techs, sending, now });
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
          isGrouped={props.isNewLook ?? false}
          tabs={tabs}
          {...jobHead(props, now)}
          {...footerProps(props, toSend, sending)}
        >
          {tabs ? (
            <OverTabs {...props} now={now} />
          ) : (
            <Body {...props} techs={techs} sending={sending} now={now} />
          )}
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
  const { job, detail, correction, choose, cancel, close, edit, closePhoto, timeZone } = props;
  const { status, techId, techName } = detail.state === "ready" ? detail.job : job;
  return (
    <>
      {props.isNewLook && close?.open ? <CloseQuestion close={close} /> : null}
      <MarkJobPaid form={props.jobPaid?.form ?? null} />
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

/** "Needs a tech, 1039" with its dot, and the urgent mark. The trail back has the number instead. */
function Status({ job, hasNumber }: { job: JobListItem; hasNumber: boolean }) {
  const { words, ...dot } = headStatus(job);
  return (
    <span style={MARKS}>
      <Badge {...dot}>
        {hasNumber ? t("jobs.rowTitle", { type: words, number: job.number }) : words}
      </Badge>{" "}
      <Marks job={job} />
    </span>
  );
}

const MARKS = { display: "flex", flexWrap: "wrap", columnGap: "var(--space-md)" } as const;

function Marks({ job }: { job: JobListItem }) {
  if (!job.imported && !job.urgent) return null;
  return (
    <span style={MARKS}>
      {job.imported ? <span>{t("jobs.imported.tag")}</span> : null}{" "}
      {job.urgent ? (
        <span style={{ color: "var(--color-status-danger)", fontWeight: 500 }}>
          {t("jobs.urgent")}
        </span>
      ) : null}
    </span>
  );
}

/** Under the name in the new look. */
function LookLine({
  job,
  now,
  timeZone,
  otherBusiness,
  userId = null,
}: Pick<JobDrawerProps, "timeZone" | "otherBusiness" | "userId"> & { job: JobDetail; now: Date }) {
  const { text, isLate } = headLine(job, { me: userId, timeZone, now });
  return (
    <>
      {otherBusiness?.name ? `${otherBusiness.name}, ` : null}
      {isLate ? (
        <span style={{ color: "var(--color-status-danger)", fontWeight: 600 }}>{text}</span>
      ) : (
        text
      )}
    </>
  );
}

/** What every tab needs to see: what just happened, and a customer who was not told. */
function OverTabs(props: OpenJob & { now: Date }) {
  const {
    detail,
    close,
    correction,
    edit,
    ownStep: step,
    userId = null,
    businessName = null,
  } = props;
  if (detail.state !== "ready") return null;
  const { job } = detail;
  const own = close?.notice?.own;
  return (
    <>
      {own ? (
        <DrawerSection isBare>
          <ClosedCard {...own} />
        </DrawerSection>
      ) : null}
      <PanelBanners
        job={job}
        closeNotice={own ? null : close?.notice}
        correctionNotice={correction.shown ? correction.notice : null}
        editNotice={edit?.notice ?? null}
        stepProblem={
          step?.jobId === job.id && step.to === ownStep(job.status) ? step.problem : null
        }
        cancel={props.cancel}
        share={props.share}
        choose={props.choose}
        sendFree={props.sendFree}
        resend={props.resend}
        timeZone={props.timeZone}
        now={props.now}
      />
      <NotToldPart job={job} userId={userId} businessName={businessName} />
    </>
  );
}

function Body({
  job,
  detail,
  correction,
  savedMoney,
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
  const details = (
    <JobDetails key={`details ${job.id}`} job={detail.job} {...{ isFromCustomer, timeZone, now }} />
  );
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
      <JobMoney
        job={job}
        detail={detail.job}
        me={userId}
        saved={savedMoney}
        {...{ correction, share, timeZone }}
      />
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
