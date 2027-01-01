import type { HeldEstimate } from "@jovi/shared";
import { type Estimate, estimateNumberText, isJobOpen, type JobDetail } from "@jovi/shared";
import { Badge, Button, PageHeader } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../new-look";
import { Banner, ConflictBanner, JobBreadcrumb, LeaveCheck, useLeaveCheck } from "../../ui";
import { STATUS_TONES } from "../estimates";
import { type EstimateEditor, useEstimateEditor } from "../hooks/use-estimate-editor";
import { EmailBanner } from "./EmailBanner";
import { DecisionCheck, SendCheck } from "./EstimateChecks";
import { EstimateItems } from "./EstimateItems";
import { AnswerCard, DetailsCard, OptionsCard, SendToCard } from "./EstimateSide";
import { NewEstimateScreen } from "./NewEstimateScreen";

/** The loaded page: items and totals beside the customer, options and answer (Figma 309:2705). */
export function EstimateScreen({
  businessId,
  job,
  held,
  timeZone,
  startRate,
  email,
  online,
  canEditCustomer,
}: {
  businessId: string;
  job: JobDetail;
  held: HeldEstimate;
  timeZone: string;
  /** The tax rate a new estimate starts with, in basis points; undefined: none. */
  startRate: number | undefined;
  /** null: the customer has none; undefined: not known (loading, or not theirs to see). */
  email: string | null | undefined;
  online: boolean;
  canEditCustomer: boolean;
}) {
  const isNewLook = useIsNewLook();
  const jobOpen = isJobOpen(job.status);
  const jobId = job.id;
  const editor = useEstimateEditor({ businessId, jobId, jobOpen, held, startRate, email, online });
  const leave = useLeaveCheck(editor.changed);
  const { shown, isEditing, actions, check } = editor;
  const hasNoEmail = email === null;
  const canAct = online && !editor.busy;
  const notices = (
    <>
      <Notices editor={editor} held={held} online={online} jobOpen={jobOpen} />
      <EmailBanner editor={editor} hasNoEmail={hasNoEmail} online={online} timeZone={timeZone} />
    </>
  );
  const checks = (
    <>
      {check?.kind === "send" ? <SendCheck check={check} busy={editor.busy} /> : null}
      {check && check.kind !== "send" ? (
        <DecisionCheck check={check} kind={check.kind} busy={editor.busy} />
      ) : null}
      {leave ? <LeaveCheck body={t("estimates.leaveBody")} {...leave} /> : null}
    </>
  );
  if (isNewLook)
    return (
      <div ref={editor.root}>
        <NewEstimateScreen
          {...{ businessId, editor, job, timeZone, email, online, canEditCustomer, notices }}
        />
        {checks}
      </div>
    );
  return (
    <div ref={editor.root}>
      <PageHeader
        eyebrow={<JobBreadcrumb job={job} here={t("estimates.card")} />}
        title={
          shown ? t("estimates.title", { number: estimateNumberText(shown) }) : t("estimates.new")
        }
        badge={
          shown ? (
            <Badge tone={STATUS_TONES[shown.status]}>{t(`estimates.status.${shown.status}`)}</Badge>
          ) : undefined
        }
        subtitle={subtitle(job, shown, held)}
        actions={
          <HeaderActions
            editor={editor}
            canAct={canAct}
            canSend={canAct && editor.hasItems && !hasNoEmail}
          />
        }
      />
      {notices}
      <div
        style={{
          display: "flex",
          // Beside each other while the items keep their row, else the side cards go under.
          flexWrap: "wrap",
          alignItems: "flex-start",
          gap: "var(--space-xxl)",
        }}
      >
        <div style={{ flex: "999 1 560px", minInlineSize: 0 }}>
          <EstimateItems editor={editor} />
        </div>
        <div
          style={{
            flex: "1 1 328px",
            minInlineSize: 0,
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-xxl)",
          }}
        >
          <SendToCard editor={editor} customer={job.customer} email={email} />
          {isEditing ? (
            <OptionsCard editor={editor} />
          ) : shown ? (
            <DetailsCard estimate={shown} timeZone={timeZone} />
          ) : null}
          {actions.includes("decide") ? (
            <AnswerCard canDecide={canAct && editor.hasItems} onDecision={editor.onAskDecision} />
          ) : null}
        </div>
      </div>
      {checks}
    </div>
  );
}

/** "Version 2 · Job number 1042 · Sarah Miller · Smart lock install"; the version once there are two. */
function subtitle(job: JobDetail, shown: Estimate | null, held: HeldEstimate): string {
  const hasVersions = (held.newest?.version ?? 1) > 1;
  return [
    shown && hasVersions ? t("estimates.version", { version: shown.version }) : null,
    t("estimates.job", { number: job.number }),
    job.customer?.name,
    job.jobType.name,
  ]
    .filter(Boolean)
    .join(" · ");
}

function HeaderActions({
  editor,
  canAct,
  canSend,
}: {
  editor: EstimateEditor;
  canAct: boolean;
  canSend: boolean;
}) {
  const { actions, isEditing } = editor;
  if (isEditing) {
    return (
      <>
        <Button
          variant={actions.includes("send") ? "secondary" : "primary"}
          disabled={!canAct || !editor.changed}
          onClick={editor.onSave}
        >
          {t("priced.save")}
        </Button>
        {actions.includes("send") ? (
          <Button disabled={!canSend} onClick={editor.onAskSend}>
            {t("priced.send")}
          </Button>
        ) : null}
      </>
    );
  }
  if (!actions.includes("revise")) return null;
  return (
    <Button variant="secondary" disabled={!canAct} onClick={editor.onRevise}>
      {t("estimates.revise")}
    </Button>
  );
}

/** What the person must know before the form: a refusal, someone else's save, an older version. */
function Notices({
  editor,
  held,
  online,
  jobOpen,
}: {
  editor: EstimateEditor;
  held: HeldEstimate;
  online: boolean;
  jobOpen: boolean;
}) {
  const { notice, isEditing, shown } = editor;
  const { previous } = held;
  return (
    <>
      {notice?.kind === "done" ? <Banner type="success" title={notice.line} body="" /> : null}
      {notice?.kind === "refused" ? <Banner type="warning" title={notice.line} body="" /> : null}
      {notice?.kind === "conflict" ? (
        <ConflictBanner
          title={t("estimates.conflict")}
          disabled={!online || editor.busy}
          onShowSaved={editor.onShowSaved}
        />
      ) : null}
      {notice?.kind === "failed" ? (
        <Banner
          type="error"
          title={t("estimates.failed")}
          body={t("priced.textStays")}
          action={{
            label: t("ui.error.retry"),
            onPress: notice.onRetry,
            disabled: !online || editor.busy,
          }}
        />
      ) : null}
      {isEditing && previous?.status === "sent" ? (
        <Banner
          type="info"
          title={t("estimates.stillStands", { version: previous.version })}
          body=""
        />
      ) : null}
      {jobOpen || shown || notice ? null : (
        <Banner type="info" title={t("estimates.closedNone")} body="" />
      )}
    </>
  );
}
