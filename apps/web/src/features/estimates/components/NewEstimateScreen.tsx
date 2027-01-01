// The estimate's page in the new look (B959, picture 40): the customer in the title, a total that counts while you type,
// the email where it goes, and one button. What is saved and sent is the editor's, as before.
import {
  DEFAULT_LOCALE,
  type Estimate,
  estimateNumberText,
  formatDate,
  type JobDetail,
} from "@jovi/shared";
import { Badge, Button, Input } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import {
  type DraftState,
  JobBreadcrumb,
  OptionLine,
  OptionLines,
  PageHeader,
  PricedItems,
  PricedPage,
  SendBar,
  TaxAndNoteLines,
  useEmailField,
  useSavesItself,
  WhereToSend,
} from "../../ui";
import { problemText, STATUS_TONES } from "../estimates";
import type { EstimateEditor } from "../hooks/use-estimate-editor";
import { EstimateItems } from "./EstimateItems";
import { AnswerCard, DetailsCard } from "./EstimateSide";

const DAY_MS = 86_400_000;

/** "January 29", or what is typed while it isn't a number of days. */
function goodUntil(typed: string, timeZone: string): string {
  const days = Number(typed);
  return Number.isInteger(days) && days > 0 && days < 1000
    ? formatDate(new Date(Date.now() + days * DAY_MS).toISOString(), {
        locale: DEFAULT_LOCALE,
        timeZone,
        show: "date",
      })
    : typed;
}

export function NewEstimateScreen({
  businessId,
  editor,
  job,
  timeZone,
  email,
  online,
  canEditCustomer,
  notices,
}: {
  businessId: string;
  editor: EstimateEditor;
  job: JobDetail;
  timeZone: string;
  /** null: the customer has none; undefined: not known. */
  email: string | null | undefined;
  online: boolean;
  canEditCustomer: boolean;
  notices: ReactNode;
}) {
  const { shown, isEditing, actions, notice } = editor;
  const { customer } = job;
  const field = useEmailField({
    businessId,
    customerId: customer?.id ?? null,
    isMissing: email === null || editor.refusedEmail,
    canEdit: canEditCustomer,
  });
  const draft: DraftState = {
    hasItems: editor.hasItems,
    isUnsaved: editor.changed,
    isReady: editor.isReady,
    isStopped: notice !== null && notice.kind !== "done",
    isNew: shown === null,
    online,
  };
  const { send } = useSavesItself({
    typed: editor.form,
    canSave: isEditing && online && draft.hasItems && draft.isUnsaved && draft.isReady,
    isStopped: draft.isStopped,
    busy: editor.busy || editor.check !== null,
    onSave: editor.onSaveQuietly,
    onSend: editor.onAskSend,
  });
  const canAct = online && !editor.busy;
  return (
    <PricedPage>
      <Title editor={editor} job={job} canAct={canAct} />
      {notices}
      <div className="priced-parts">
        <div className="priced-main">
          {isEditing ? (
            <PricedItems fields={editor} saved={null} isStale={false} isLive />
          ) : (
            <EstimateItems editor={editor} />
          )}
        </div>
        <div className="priced-side">
          <WhereToSend customer={customer} email={email} field={field} />
          {isEditing ? (
            <OptionLines>
              <GoodUntil editor={editor} timeZone={timeZone} />
              <TaxAndNoteLines fields={editor} customer={customer} />
            </OptionLines>
          ) : shown ? (
            <DetailsCard estimate={shown} timeZone={timeZone} />
          ) : null}
          {actions.includes("decide") ? (
            <AnswerCard canDecide={canAct && editor.hasItems} onDecision={editor.onAskDecision} />
          ) : null}
        </div>
      </div>
      {isEditing ? (
        <SendBar
          draft={draft}
          email={field}
          customer={customer}
          isOff={editor.check !== null}
          onSend={send}
        />
      ) : null}
    </PricedPage>
  );
}

function Title({
  editor: { shown, isEditing, actions, onRevise },
  job,
  canAct,
}: {
  editor: EstimateEditor;
  job: JobDetail;
  canAct: boolean;
}) {
  const number = shown ? t("estimates.title", { number: estimateNumberText(shown) }) : null;
  const { customer } = job;
  return (
    <PageHeader
      eyebrow={<JobBreadcrumb job={job} here={number ?? t("estimates.card")} />}
      title={
        customer?.name
          ? t("estimates.titleFor", { name: customer.name })
          : (number ?? t("estimates.new"))
      }
      badge={shown && !isEditing ? <Status estimate={shown} /> : undefined}
      subtitle={[
        shown && shown.version > 1 ? t("estimates.version", { version: shown.version }) : null,
        job.jobType.name,
        customer?.address,
      ]
        .filter(Boolean)
        .join(", ")}
      actions={
        !isEditing && actions.includes("revise") ? (
          <Button variant="secondary" disabled={!canAct} onClick={onRevise}>
            {t("estimates.revise")}
          </Button>
        ) : undefined
      }
    />
  );
}

const Status = ({ estimate: { status } }: { estimate: Estimate }) => (
  <Badge tone={STATUS_TONES[status]}>{t(`estimates.status.${status}`)}</Badge>
);

function GoodUntil({ editor, timeZone }: { editor: EstimateEditor; timeZone: string }) {
  const { form, problems, onField } = editor;
  const problem = problems.validDays;
  return (
    <OptionLine
      title={t("estimates.goodUntil")}
      value={goodUntil(form.validDays, timeZone)}
      isWrong={Boolean(problem)}
    >
      <Input
        name="validDays"
        data-field="validDays"
        label={t("estimates.goodFor")}
        inputMode="numeric"
        autoComplete="off"
        autoFocus
        value={form.validDays}
        onChange={({ target }) => onField("validDays", { validDays: target.value })}
        error={problem && problemText("validDays", problem)}
      />
    </OptionLine>
  );
}
