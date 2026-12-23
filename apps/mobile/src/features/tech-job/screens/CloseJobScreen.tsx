// Payment / Close job (design/mobile/payment): Enter amount, Parts used, Check and close, then
// the API's split. Customer canceled asks only the reason (F4). The split preview before close
// is B90; one photo of the work B67; receipt SMS B30. With no network the close is saved and
// sent later (B28). Specs: agent-os/specs/2026-12-14-1620-close-job-screens,
// 2026-12-14-2020-tech-offline, 2026-12-14-2105-close-split-preview, 2026-12-21-0230-close-photo
import { type Cents, cleanLines, formatMoney, type JobWork } from "@jovi/shared";
import {
  LegacyButton as Button,
  ChoiceChips,
  colors,
  radius,
  space,
  TextField,
  textStyles,
} from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { errorMessage, t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import type { Read } from "../../my-schedule";
import {
  amountCents,
  type CloseBody,
  type CloseChoice,
  type CloseForm,
  canGoOn,
  closeBody,
  emailFrom,
  emailProblem,
  emptyCloseForm,
  groupOf,
  nextAction,
  partsTotals,
  pickGroup,
  pickMethod,
  pickPaidTo,
  typeAmount,
} from "../close-form";
import { type SendOutcome, savedMoney } from "../close-outbox";
import { hasPhotoRow } from "../close-photo";
import { checkLines, type PreviewView } from "../close-preview";
import { closedSummary } from "../close-send";
import { PhotoStep } from "../components/ClosePhoto";
import { NumberPad } from "../components/NumberPad";
import { PartsEditor } from "../components/PartsEditor";
import { SplitPreview } from "../components/SplitPreview";
import { useCloseJob } from "../hooks/use-close-job";
import { useClosePhoto } from "../hooks/use-close-photo";
import { useClosePreview } from "../hooks/use-close-preview";
import { workKeyFor } from "../moved-job";
import type { CloseMode } from "../routes";

// Built on each render, so the words follow the locale (constants-and-text.md).
const groups = () =>
  (["cash", "card", "other"] as const).map((value) => ({
    value,
    label: t(`close.method.${value}`),
  }));
const others = () =>
  (["check", "zelle", "venmo"] as const).map((value) => ({
    value,
    label: t(`close.method.${value}`),
  }));
const receivers = () =>
  (["tech", "business"] as const).map((value) => ({ value, label: t(`close.paidTo.${value}`) }));

export function CloseJobScreen({
  businessId,
  jobId,
  mode,
}: {
  businessId: string;
  jobId: string;
  mode: CloseMode;
}) {
  const router = useRouter();
  const { send, outcome, savedBody, clearOutcome } = useCloseJob(businessId, jobId);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(useStartForm(businessId, jobId));
  const [reason, setReason] = useState("");
  const [triedReason, setTriedReason] = useState(false);
  const [askConfirm, setAskConfirm] = useState(false);
  const preview = useClosePreview(businessId, jobId, form);
  const photo = useClosePhoto();

  const choice: CloseChoice =
    mode === "canceled" ? { kind: "canceled", reason } : { kind: "done", form };
  const sendClose = (confirmed: boolean) => {
    const body = closeBody(businessId, choice, confirmed);
    if (!body) return;
    const withPhoto = hasPhotoRow(mode) ? photo.takeForClose() : null;
    send.mutate({ body, photo: withPhoto, onPhotoLost: photo.lost });
  };
  const toToday = () => router.dismissTo("/today");

  if (outcome?.kind === "closed") {
    return <Closed summary={closedSummary(outcome.close)} onDone={toToday} />;
  }
  // Saved with no network, or opened again while it waits: no second close can start (F15).
  if (savedBody) return <Saved body={savedBody} onDone={toToday} />;
  // F4 question: asked before sending, or when the API says the parts cost more (409).
  const showConfirm = askConfirm || outcome?.kind === "confirm_parts";

  const back = () => {
    clearOutcome();
    if (step > 1) setStep(step - 1);
    else router.back();
  };

  return (
    <SafeAreaView style={styles.screen}>
      <Header mode={mode} step={step} onBack={back} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {mode === "canceled" ? (
          <ReasonField reason={reason} onChange={setReason} tried={triedReason} />
        ) : null}
        {mode === "done" && step === 1 ? <AmountStep form={form} onChange={setForm} /> : null}
        {mode === "done" && step === 2 ? (
          <>
            <Text style={styles.title}>{t("close.partsTitle")}</Text>
            <Text style={styles.muted}>{t("close.partsHint")}</Text>
            <PartsEditor parts={form.parts} onChange={(parts) => setForm({ ...form, parts })} />
            <SplitPreview view={preview.view} onRetry={preview.retry} />
          </>
        ) : null}
        {mode === "done" && step === 3 ? (
          <Check form={form} preview={preview.view} photo={photo} />
        ) : null}
        <Answer outcome={outcome} onBack={() => router.back()} />
        {showConfirm ? (
          <ConfirmParts
            sending={send.isPending}
            onAnswer={(yes) => {
              setAskConfirm(false);
              clearOutcome();
              if (yes) sendClose(true);
            }}
          />
        ) : null}
      </ScrollView>
      {showConfirm ? null : (
        <Button
          variant="accent"
          label={footerLabel(mode, step)}
          loading={send.isPending}
          disabled={mode === "done" && (!canGoOn(form) || photo.state.kind === "working")}
          onPress={() => {
            clearOutcome();
            setTriedReason(true);
            const action = nextAction(mode, step, amountCents(form.amountText), form.parts);
            if (action === "next") setStep(step + 1);
            else if (action === "confirm") setAskConfirm(true);
            else sendClose(false);
          }}
        />
      )}
    </SafeAreaView>
  );
}

function AmountStep({ form, onChange }: { form: CloseForm; onChange: (form: CloseForm) => void }) {
  const [otherOpen, setOtherOpen] = useState(groupOf(form.paymentMethod) === "other");
  const group = otherOpen ? "other" : groupOf(form.paymentMethod);
  return (
    <>
      <Text style={styles.title}>{t("close.amountTitle")}</Text>
      <Text style={styles.muted}>{t("close.amountHint")}</Text>
      <Text style={styles.amount}>{formatMoney(amountCents(form.amountText) as Cents)}</Text>
      <ChoiceChips
        label={t("close.method")}
        choices={groups()}
        picked={group}
        onPick={(value) => {
          if (!value) return;
          setOtherOpen(value === "other");
          onChange(pickGroup(form, value));
        }}
      />
      {group === "other" ? (
        <ChoiceChips
          label={t("close.otherMethod")}
          choices={others()}
          picked={groupOf(form.paymentMethod) === "other" ? form.paymentMethod : null}
          onPick={(value) => {
            if (value) onChange(pickMethod(form, value));
          }}
        />
      ) : null}
      <EmailField email={form.email} onChange={(email) => onChange({ ...form, email })} />
      {form.paymentMethod ? (
        <ChoiceChips
          label={t("close.paidTo")}
          choices={receivers()}
          picked={form.paidTo}
          onPick={(value) => {
            if (value) onChange(pickPaidTo(form, value));
          }}
        />
      ) : null}
      <NumberPad
        onKey={(key) => onChange({ ...form, amountText: typeAmount(form.amountText, key) })}
      />
    </>
  );
}

/** F4: "Are you sure? The parts cost more than the job." Inline, as in the design, and testable. */
function ConfirmParts({
  sending,
  onAnswer,
}: {
  sending: boolean;
  onAnswer: (yes: boolean) => void;
}) {
  return (
    <View style={styles.confirm} accessibilityRole="alert">
      <Text style={styles.headline}>{t("close.partsConfirmTitle")}</Text>
      <Text style={styles.muted}>{t("close.partsConfirmBody")}</Text>
      <Button
        variant="destructive"
        label={t("close.partsConfirmYes")}
        loading={sending}
        onPress={() => onAnswer(true)}
      />
      <Button variant="ghost" label={t("close.cancel")} onPress={() => onAnswer(false)} />
    </View>
  );
}

/** A new close form, the email filled from the work view the job screen under this one holds. */
function useStartForm(businessId: string, jobId: string): CloseForm {
  const queryClient = useQueryClient();
  const userId = useSignedIn()?.userId;
  const work = queryClient.getQueryData<Read<JobWork>>(workKeyFor(userId, businessId, jobId));
  return { ...emptyCloseForm(), email: work ? emailFrom(work.value) : "" };
}

/** N.3: optional customer email for the receipt and review request (B133). */
function EmailField({ email, onChange }: { email: string; onChange: (email: string) => void }) {
  return (
    <TextField
      label={t("close.email.label")}
      helper={t("close.email.hint")}
      value={email}
      onChangeText={onChange}
      placeholder={t("close.email.placeholder")}
      error={emailProblem(email) ? t("newJob.problem.emailInvalid") : null}
      keyboardType="email-address"
      textContentType="emailAddress"
      autoComplete="email"
      autoCorrect={false}
      maxLength={254}
      ltr
    />
  );
}

function ReasonField({
  reason,
  onChange,
  tried,
}: {
  reason: string;
  onChange: (reason: string) => void;
  tried: boolean;
}) {
  return (
    <TextField
      label={t("close.reason")}
      value={reason}
      onChangeText={onChange}
      maxLength={300}
      error={tried && cleanLines(reason) === "" ? t("close.reasonNeeded") : undefined}
    />
  );
}

function Header({ mode, step, onBack }: { mode: CloseMode; step: number; onBack: () => void }) {
  return (
    <View style={styles.header}>
      <Button variant="ghost" size="small" label={t("close.back")} onPress={onBack} />
      <Text accessibilityRole="header" style={styles.headerTitle}>
        {mode === "canceled" ? t("close.canceledTitle") : t("close.title")}
      </Text>
      <Text style={styles.muted}>
        {t("close.step", { step, total: mode === "canceled" ? 1 : 3 })}
      </Text>
    </View>
  );
}

function footerLabel(mode: CloseMode, step: number): string {
  if (mode === "canceled") return t("close.sendCanceled");
  if (step === 1) return t("close.toParts");
  if (step === 2) return t("close.continue");
  return t("close.send");
}

/** Check and close: the API's split preview ("You keep"), what the tech typed, the photo (B67). */
function Check({
  form,
  preview,
  photo,
}: {
  form: CloseForm;
  preview: PreviewView;
  photo: ReturnType<typeof useClosePhoto>;
}) {
  const parts = partsTotals(form.parts);
  const method = form.paymentMethod;
  return (
    <>
      <Text style={styles.title}>{t("close.checkTitle")}</Text>
      {preview.kind === "ready" ? (
        <YouKeep lines={checkLines(preview.preview)} />
      ) : (
        <Text style={styles.note}>
          {t(preview.kind === "changed" ? "close.changed" : "close.splitNote")}
        </Text>
      )}
      <Text style={styles.muted}>{t("close.entered")}</Text>
      <View style={styles.card}>
        <Row
          label={t("close.collected", { method: method ? t(`close.method.${method}`) : "" })}
          value={formatMoney(amountCents(form.amountText) as Cents)}
        />
        <Row label={t("close.partsYouPaid")} value={formatMoney(parts.techPaidCents as Cents)} />
        <Row
          label={t("close.partsBusinessPaid")}
          value={formatMoney(parts.businessPaidCents as Cents)}
        />
        <Row label={t("close.paidToRow")} value={t(`close.paidTo.${form.paidTo}`)} />
      </View>
      <PhotoStep photo={photo} preview={preview} />
    </>
  );
}

function YouKeep({ lines }: { lines: ReturnType<typeof checkLines> }) {
  return (
    <View style={styles.card}>
      <Text style={styles.muted}>{t("close.youKeep")}</Text>
      <Text style={styles.amount}>{formatMoney(lines.keepCents)}</Text>
      <Text style={styles.headline}>
        {t(lines.move.textKey, { amount: formatMoney(lines.move.cents) })}
      </Text>
      <Text style={styles.muted}>{t("close.preview.howSplitTitle")}</Text>
      <Text style={styles.muted}>{t(lines.howSplit.textKey, lines.howSplit.params)}</Text>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function Answer({ outcome, onBack }: { outcome: SendOutcome | null; onBack: () => void }) {
  if (outcome?.kind === "changed") {
    return (
      <View style={styles.answer}>
        <Text style={styles.problem}>{t("close.changed")}</Text>
        <Button variant="tinted" label={t("close.backToJob")} onPress={onBack} />
      </View>
    );
  }
  if (outcome?.kind === "offline") return <Text style={styles.problem}>{t("close.offline")}</Text>;
  if (outcome?.kind === "failed") {
    return <Text style={styles.problem}>{errorMessage(outcome.error)}</Text>;
  }
  return null;
}

/** Close job / Offline (design): the close waits on this phone and sends by itself. */
function Saved({ body, onDone }: { body: CloseBody; onDone: () => void }) {
  const money = savedMoney(body);
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.card} accessibilityRole="alert">
          <Text style={styles.muted}>{t("close.savedLabel")}</Text>
          <Text accessibilityRole="header" style={styles.headline}>
            {t("close.savedTitle")}
          </Text>
          {money ? (
            <Text style={styles.muted}>
              {t("close.savedMoney", {
                method: t(`close.method.${money.method}`),
                amount: formatMoney(money.amountCents as Cents),
              })}
            </Text>
          ) : null}
          <Text style={styles.muted}>{t("close.savedBody")}</Text>
        </View>
      </ScrollView>
      <Button variant="accent" label={t("close.backToToday")} onPress={onDone} />
    </SafeAreaView>
  );
}

/** After close: the API's numbers, never the app's own split (F4). */
function Closed({
  summary,
  onDone,
}: {
  summary: ReturnType<typeof closedSummary>;
  onDone: () => void;
}) {
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.body}>
        <Text accessibilityRole="header" style={styles.title}>
          {t("close.doneTitle")}
        </Text>
        {summary.kind === "canceled" ? (
          <Text style={styles.muted}>{t("close.canceledDone")}</Text>
        ) : (
          <View style={styles.card}>
            <Text style={styles.muted}>{t("close.youKeep")}</Text>
            <Text style={styles.amount}>{formatMoney(summary.keepCents)}</Text>
            <Text style={styles.muted}>
              {t("close.businessShare", { amount: formatMoney(summary.businessCents) })}
            </Text>
            <Text style={styles.headline}>
              {t(`close.move.${summary.move.kind}`, {
                amount: formatMoney(summary.move.cents),
              })}
            </Text>
          </View>
        )}
      </ScrollView>
      <Button variant="accent" label={t("close.done")} onPress={onDone} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: space.lg, gap: space.md, backgroundColor: colors.background },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headerTitle: { ...textStyles.headline, color: colors.ink },
  body: { gap: space.lg, paddingBottom: space.xxl },
  title: { ...textStyles.title1, color: colors.ink },
  headline: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  note: {
    ...textStyles.callout,
    color: colors.ink,
    padding: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
  },
  amount: { ...textStyles.numberXl, color: colors.ink },
  card: {
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.separator,
  },
  row: { flexDirection: "row", justifyContent: "space-between", gap: space.md },
  rowLabel: { ...textStyles.callout, color: colors.inkMuted, flexShrink: 1 },
  rowValue: { ...textStyles.headline, color: colors.ink },
  answer: { gap: space.md },
  problem: { ...textStyles.footnote, color: colors.danger, textAlign: "center" },
  confirm: {
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.dangerSoft,
  },
});
