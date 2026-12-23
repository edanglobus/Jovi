import { type Estimate, isJobOpen, type JobDetail } from "@jovi/shared";
import { Badge, Button, PageHeader } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLink, Banner } from "../../ui";
import { type HeldEstimate, numberText, STATUS_TONES } from "../estimates";
import { type EstimateEditor, useEstimateEditor } from "../hooks/use-estimate-editor";
import { useLeaveCheck } from "../hooks/use-leave-check";
import { EmailBanner } from "./EmailBanner";
import { DecisionCheck, LeaveCheck, SendCheck } from "./EstimateChecks";
import { EstimateItems } from "./EstimateItems";
import { AnswerCard, CustomerCard, DetailsCard, OptionsCard } from "./EstimateSide";

/** The loaded page: items and totals beside the customer, options and answer (Figma 309:2705). */
export function EstimateScreen({
  businessId,
  job,
  held,
  timeZone,
  email,
  online,
}: {
  businessId: string;
  job: JobDetail;
  held: HeldEstimate;
  timeZone: string;
  /** null: the customer has none; undefined: not known (loading, or not theirs to see). */
  email: string | null | undefined;
  online: boolean;
}) {
  const jobOpen = isJobOpen(job.status);
  const editor = useEstimateEditor({ businessId, jobId: job.id, jobOpen, held, email, online });
  const leave = useLeaveCheck(editor.changed);
  const { shown, isEditing, actions, check } = editor;
  const hasNoEmail = email === null;
  const canAct = online && !editor.busy;
  return (
    <div ref={editor.root}>
      <PageHeader
        eyebrow={
          <>
            <AppLink
              href="/jobs"
              style={{ color: "var(--color-text-link)", textDecoration: "none" }}
            >
              {t("nav.jobs")}
            </AppLink>
            {t("estimates.crumb", { number: job.number })}
          </>
        }
        title={shown ? t("estimates.title", { number: numberText(shown) }) : t("estimates.new")}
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
      <Notices editor={editor} held={held} online={online} jobOpen={jobOpen} />
      <EmailBanner editor={editor} hasNoEmail={hasNoEmail} online={online} />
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
          <CustomerCard
            customer={job.customer}
            email={email}
            isDraft={isEditing}
            needsEmail={actions.includes("send") && (hasNoEmail || editor.refusedEmail)}
          />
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
      {check?.kind === "send" ? <SendCheck check={check} busy={editor.busy} /> : null}
      {check && check.kind !== "send" ? (
        <DecisionCheck check={check} kind={check.kind} busy={editor.busy} />
      ) : null}
      {leave ? <LeaveCheck {...leave} /> : null}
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
          {t("estimates.save")}
        </Button>
        {actions.includes("send") ? (
          <Button disabled={!canSend} onClick={editor.onAskSend}>
            {t("estimates.send")}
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
        <Banner
          type="warning"
          title={t("estimates.conflict")}
          body={t("estimates.conflictBody")}
          action={{
            label: t("estimates.showSaved"),
            onPress: editor.onShowSaved,
            disabled: !online || editor.busy,
          }}
        />
      ) : null}
      {notice?.kind === "failed" ? (
        <Banner
          type="error"
          title={t("estimates.failed")}
          body={t("estimates.failedBody")}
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
