// The cards of the estimate page around its items (B485): its head, what is wrong with its email, the
// totals, the options of a draft, the details of a frozen one, and the customer's answer.
import { type Estimate, estimateNumberText, handDecisionWays, tokens } from "@jovi/shared";
import {
  Badge,
  Button,
  Card,
  ChoiceChips,
  FormNote,
  GroupCard,
  HeadCard,
  Input,
  ListRow,
  MoneyLines,
  NoteBox,
} from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { EstimateCheck, EstimateFlow, EstimatePageView } from "../estimate-flow";
import type { EstimateJob } from "../estimate-read";
import {
  checkWords,
  detailRows,
  emailProblem,
  headLine,
  problemText,
  STATUS_TONES,
  totalLines,
} from "../estimate-view";

type Props = { view: EstimatePageView; flow: EstimateFlow };

export function EstimateHead({
  view: { shown, held },
  job,
  email,
}: {
  view: EstimatePageView;
  job: EstimateJob;
  email: string | null | undefined;
}) {
  const hasVersions = (held.newest?.version ?? 1) > 1;
  return (
    <HeadCard
      title={
        shown ? t("estimates.numbered", { number: estimateNumberText(shown) }) : t("estimates.new")
      }
      line={headLine(job, email)}
      end={
        shown ? (
          <View style={styles.row}>
            {hasVersions ? (
              <FormNote>{t("estimates.version", { version: shown.version })}</FormNote>
            ) : null}
            <Badge tone={STATUS_TONES[shown.status]}>{t(`estimates.status.${shown.status}`)}</Badge>
          </View>
        ) : null
      }
    />
  );
}

/** The last email failed, or went to an address that is not saved any more, with Resend (B532), or waits (B525). */
export function EmailProblem({ view, flow, timeZone }: Props & { timeZone: string }) {
  const problem = emailProblem(view, timeZone);
  if (!problem) return null;
  const { isFailed, line, body } = problem;
  return (
    <Card>
      <View style={styles.stack}>
        {isFailed ? <FormNote tone="error">{line}</FormNote> : <FormNote announce>{line}</FormNote>}
        {body ? <FormNote>{body}</FormNote> : null}
        {view.canResend ? (
          <Button
            variant="secondary"
            size="md"
            loading={view.busy === "resend"}
            disabled={view.busy !== null}
            onPress={flow.resend}
          >
            {t("estimates.resend")}
          </Button>
        ) : null}
      </View>
    </Card>
  );
}

export function EstimateTotals({ view }: { view: EstimatePageView }) {
  return (
    <Card>
      <MoneyLines
        lines={totalLines(view)}
        {...(view.isStale && { note: t("estimates.saveForTotal") })}
      />
    </Card>
  );
}

export function EstimateOptions({ view: { form, problems }, flow }: Props) {
  const errorOf = (field: "validDays" | "taxPercent" | "note") => {
    const error = problemText(field, problems[field]);
    return error && { error };
  };
  return (
    <Card>
      <View style={styles.stack}>
        <Input
          label={t("estimates.validFor")}
          inputMode="numeric"
          value={form.validDays}
          onChangeText={(validDays) => flow.type("validDays", { validDays })}
          {...errorOf("validDays")}
        />
        <Input
          label={t("estimates.tax")}
          inputMode="decimal"
          placeholder={t("estimates.noTax")}
          value={form.taxPercent}
          onChangeText={(taxPercent) => flow.type("taxPercent", { taxPercent })}
          {...errorOf("taxPercent")}
        />
        <Input
          label={t("estimates.note")}
          multiline
          value={form.note}
          onChangeText={(note) => flow.type("note", { note })}
          {...errorOf("note")}
        />
      </View>
    </Card>
  );
}

export function EstimateDetails({ estimate, timeZone }: { estimate: Estimate; timeZone: string }) {
  return (
    <GroupCard title={t("estimates.details")}>
      {detailRows(estimate, timeZone).map((row) => (
        <ListRow key={row.title} {...row} />
      ))}
      {estimate.note ? <ListRow title={t("estimates.note")} line={estimate.note} /> : null}
    </GroupCard>
  );
}

/** The customer said yes or no some other way: the owner marks it, after a check in the card's place. */
export function CustomerAnswer({ view, flow }: Props) {
  const { check, busy, hasItems } = view;
  const isOff = busy !== null || !hasItems;
  return (
    <GroupCard title={t("estimates.answer")}>
      <View style={[styles.stack, styles.padded]}>
        {check && check.kind !== "send" ? (
          <AnswerCheck check={check} busy={busy !== null} flow={flow} />
        ) : (
          <>
            <FormNote>{t("estimates.answerBody")}</FormNote>
            <View style={styles.buttons}>
              <Button
                variant="secondary"
                size="md"
                disabled={isOff}
                onPress={() => flow.ask("approved")}
              >
                {t("estimates.markApproved")}
              </Button>
              <Button
                variant="secondary"
                size="md"
                disabled={isOff}
                onPress={() => flow.ask("declined")}
              >
                {t("estimates.markDeclined")}
              </Button>
            </View>
          </>
        )}
      </View>
    </GroupCard>
  );
}

function AnswerCheck({
  check,
  busy,
  flow,
}: {
  check: EstimateCheck;
  busy: boolean;
  flow: EstimateFlow;
}) {
  const { title, body } = checkWords(check);
  return (
    <>
      <NoteBox title={title}>{body}</NoteBox>
      <ChoiceChips
        label={t("estimates.howAsk")}
        choices={handDecisionWays.map((value) => ({ value, label: t(`estimates.way.${value}`) }))}
        picked={check.way}
        onPick={flow.pickWay}
        disabled={busy}
      />
      {check.problem ? <FormNote tone="error">{check.problem}</FormNote> : null}
      <View style={styles.buttons}>
        <Button variant="secondary" size="md" disabled={busy} onPress={flow.cancel}>
          {t("estimates.cancel")}
        </Button>
        <Button size="md" loading={busy} disabled={check.way === null} onPress={flow.confirm}>
          {t("estimates.confirm")}
        </Button>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: tokens.space[3] },
  stack: { gap: tokens.space[3] },
  padded: { padding: tokens.space[4] },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: tokens.space[2] },
});
