// The estimate page in the new look (B936, design/v4/servlex-look 32): a draft as "New estimate", a sent one with who
// it is for, how far it is and what can be done. ../screens/EstimateScreen reads it; the two looks stand side by side
// until B920 (ADR 0028).
import { callUrl, type EstimateDecision, handDecisionWays } from "@jovi/shared";
import {
  AmountCard,
  AnswerTiles,
  AskCard,
  Button,
  FormNote,
  GroupCard,
  InputRow,
  ListRow,
  StepLine,
} from "@jovi/ui";
import { t } from "../../../i18n";
import { useContactTiles } from "../../job-page";
import {
  centsText,
  DraftFooter,
  DraftNote,
  FrozenItems,
  GoesWith,
  Happened,
  LastPress,
  NewItems,
  PageFrame,
  SaveDraft,
  Totals,
  whoText,
} from "../../priced";
import { BottomSheet } from "../../shell";
import type { EstimateFlow, EstimatePageView } from "../estimate-flow";
import {
  askText,
  goodUntil,
  happened,
  headOf,
  saidText,
  stepsOf,
  waitsFor,
} from "../estimate-look";
import { checkWords, emailProblem, validDaysProblem } from "../estimate-view";
import type { ReadyPage } from "../hooks/use-estimate-page";

type Props = { view: EstimatePageView; flow: EstimateFlow; page: ReadyPage };

export function NewEstimate(props: Props) {
  return (
    <>
      {props.view.isEditing ? <Draft {...props} /> : <Sent {...props} />}
      <AnswerSheet {...props} />
    </>
  );
}

function Said({ view, flow }: Pick<Props, "view" | "flow">) {
  return (
    <LastPress
      notice={view.notice}
      busy={view.busy !== null}
      conflict={t("estimates.conflict")}
      onShowSaved={flow.showSaved}
    />
  );
}

function Draft({ view, flow, page: { job, email, timeZone } }: Props) {
  const { busy, changed, hasItems, form, problems, held } = view;
  const isOff = busy !== null;
  const who = whoText(job.customerName);
  const { previous } = held;
  const error = validDaysProblem(problems.validDays);
  return (
    <PageFrame
      {...headOf(view, job)}
      backLabel={t("priced.cancelEdit")}
      backEnd={
        <SaveDraft canSave={!isOff && changed} isSaving={busy === "save"} onSave={flow.save} />
      }
      footer={
        <DraftFooter
          view={view}
          who={who}
          said={<Said view={view} flow={flow} />}
          noEmail={email === null ? t("estimates.noEmail") : null}
          canSend={!isOff && hasItems && email !== null}
          isSending={busy === "ask"}
          onSend={() => flow.ask("send")}
        />
      }
    >
      <EmailLine view={view} timeZone={timeZone} />
      {previous?.status === "sent" ? (
        <FormNote>{t("priced.stillStands", { version: previous.version })}</FormNote>
      ) : null}
      {/* Its first item waits for a press: a sheet over a page that just opened hides it. */}
      <NewItems view={view} flow={flow} openItem={flow.state().openItem ?? null} />
      {hasItems ? <Totals view={view} /> : null}
      <GoesWith view={view} email={email} onType={flow.type}>
        <InputRow
          icon="calendar"
          label={t("estimates.look.goodFor")}
          inputMode="numeric"
          value={form.validDays}
          onChangeText={(validDays) => flow.type("validDays", { validDays })}
          hint={goodUntil(form.validDays, new Date(), timeZone)}
          error={error}
        />
      </GoesWith>
      <DraftNote view={view} who={who} onType={flow.type} />
      <Rows view={view} flow={flow} email={email} />
    </PageFrame>
  );
}

function Sent({ view, flow, page: { job, email, timeZone } }: Props) {
  const { shown, notice } = view;
  const contact = useContactTiles({ phone: null, address: null });
  const steps = shown && stepsOf(shown, timeZone);
  const phone = shown?.status === "sent" ? job.customerPhone : null;
  const said = notice ? <Said key="said" view={view} flow={flow} /> : null;
  const call = phone ? (
    <Button key="call" icon="phone" variant="soft" onPress={() => contact.open(callUrl(phone))}>
      {t("priced.call", { who: whoText(job.customerName) })}
    </Button>
  ) : null;
  return (
    <PageFrame {...headOf(view, job)} footer={said || call ? [said, call] : undefined}>
      {contact.hasFailed ? <FormNote tone="error">{t("techJob.linkFailed")}</FormNote> : null}
      {shown ? (
        <>
          <AmountCard isOnPage label={t("priced.total")} amount={centsText(shown.totalCents)} />
          <Answer view={view} flow={flow} job={job} timeZone={timeZone} />
          {steps ? <StepLine {...steps} /> : null}
          <EmailLine view={view} timeZone={timeZone} />
          <FrozenItems priced={shown} />
          <Rows view={view} flow={flow} email={email} />
          <Happened events={happened(shown, timeZone)} />
        </>
      ) : (
        <FormNote>{t("estimates.closedNone")}</FormNote>
      )}
    </PageFrame>
  );
}

/** What it waits for, with what they said as two buttons for who may mark it. */
function Answer({
  view: { shown, actions, busy, hasItems },
  flow,
  job: { customerName },
  timeZone,
}: Pick<Props, "view" | "flow"> & Pick<ReadyPage, "job" | "timeZone">) {
  const waits = shown && waitsFor(shown, customerName, timeZone);
  if (!waits) return null;
  const disabled = busy !== null || !hasItems;
  const answer = (decision: EstimateDecision) => ({
    label: saidText(decision, customerName),
    disabled,
    onPress: () => flow.ask(decision),
  });
  return (
    <AskCard
      {...waits}
      answers={
        actions.includes("decide")
          ? { main: answer("approved"), second: answer("declined") }
          : undefined
      }
    />
  );
}

/** The email that didn't go out, waits, or went to an old address. */
function EmailLine({ view, timeZone }: { view: EstimatePageView; timeZone: string }) {
  const problem = emailProblem(view, timeZone);
  if (!problem) return null;
  const { isFailed, line, body } = problem;
  return (
    <>
      {isFailed ? <FormNote tone="error">{line}</FormNote> : <FormNote announce>{line}</FormNote>}
      {body ? <FormNote>{body}</FormNote> : null}
    </>
  );
}

/** What can be done beside the page's one button. */
function Rows({
  view: { actions, busy, canResend },
  flow,
  email,
}: Pick<Props, "view" | "flow"> & Pick<ReadyPage, "email">) {
  const isOff = busy !== null;
  const rows = [
    canResend ? (
      <ListRow
        key="again"
        icon="message"
        title={t("priced.sendAgain")}
        {...(email && { line: t("priced.to", { email }) })}
        disabled={isOff}
        onPress={flow.resend}
      />
    ) : null,
    actions.includes("revise") ? (
      <ListRow
        key="revise"
        icon="copy"
        title={t("priced.revise")}
        line={t("priced.reviseLine")}
        disabled={isOff}
        onPress={flow.revise}
      />
    ) : null,
  ].filter((row) => row !== null);
  return rows.length > 0 ? <GroupCard>{rows}</GroupCard> : null;
}

/** They said yes or no some other way than the email: a press on how is the answer. */
function AnswerSheet({ view: { check, busy }, flow, page: { job } }: Props) {
  if (!check || check.kind === "send") return null;
  const isBusy = busy !== null;
  return (
    <BottomSheet
      title={askText(check.kind, check.estimate, job.customerName)}
      line={checkWords(check).body}
      closeLabel={t("priced.cancel")}
      isBusy={isBusy}
      onClose={flow.cancel}
    >
      {check.problem ? (
        <FormNote announce tone="error">
          {check.problem}
        </FormNote>
      ) : null}
      <AnswerTiles
        label={t("estimates.howAsk")}
        answers={handDecisionWays.map((id) => ({ id, label: t(`estimates.way.${id}`) }))}
        disabled={isBusy}
        working={isBusy ? check.way : null}
        onAnswer={(way) => {
          flow.pickWay(way);
          flow.confirm();
        }}
      />
    </BottomSheet>
  );
}
