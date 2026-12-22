// Give job back (B115): the Reason prompt (design job-flow, Cancel job / Reason prompt) and its
// states (design states-job-flow: Empty, Loading, Error, Offline, Long content), with words for a
// hand-back. What shows and what is sent is decided in ../hand-back.ts.
import { LegacyButton as Button, colors, radius, space, TextField, textStyles } from "@jovi/ui";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { ReasonRow } from "../components/ReasonRow";
import { HAND_BACK_REASONS, type HandBackChoice, noteMaxLength } from "../hand-back";
import { useHandBack } from "../hooks/use-hand-back";

export function HandBackScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const { give, keep, sending, outcome, clearOutcome } = useHandBack(businessId, jobId);
  const [choice, setChoice] = useState<HandBackChoice | null>(null);
  const [note, setNote] = useState("");
  const send = () => void give(choice, note);
  const pick = (value: HandBackChoice) => {
    setChoice(value);
    if (outcome?.kind === "empty" || outcome?.kind === "needs_note") clearOutcome();
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={styles.heading}>
          {t("techJob.handBack.heading")}
        </Text>
        <StateCard outcome={outcome} sending={sending} />
        <View style={styles.sheet}>
          <Text style={styles.title}>{t("techJob.handBack.title")}</Text>
          <Text style={styles.muted}>{t("techJob.handBack.who")}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={t("techJob.handBack.reasons")}>
            <View style={styles.rows}>
              {HAND_BACK_REASONS.map((reason) => (
                <ReasonRow
                  key={reason.value}
                  label={t(reason.label)}
                  picked={choice === reason.value}
                  onPick={() => pick(reason.value)}
                />
              ))}
            </View>
          </View>
          <TextField
            label={t("techJob.handBack.note")}
            value={note}
            onChangeText={setNote}
            multiline
            maxLength={noteMaxLength(choice)}
            editable={!sending}
            error={outcome?.kind === "needs_note" ? t("techJob.handBack.noteNeeded") : null}
          />
        </View>
      </ScrollView>
      <View style={styles.actions}>
        <Actions
          outcome={outcome}
          sending={sending}
          canSend={choice !== null}
          onSend={send}
          onKeep={keep}
        />
      </View>
    </SafeAreaView>
  );
}

type Outcome = ReturnType<typeof useHandBack>["outcome"];

/** Error and Offline offer to send again (same key); otherwise give back, then Keep the job. */
function Actions({
  outcome,
  sending,
  canSend,
  onSend,
  onKeep,
}: {
  outcome: Outcome;
  sending: boolean;
  canSend: boolean;
  onSend: () => void;
  onKeep: () => void;
}) {
  const again =
    outcome?.kind === "failed"
      ? t("techJob.retry")
      : outcome?.kind === "offline"
        ? t("techJob.handBack.checkConnection")
        : null;
  return (
    <>
      {again ? (
        <Button variant="accent" label={again} loading={sending} onPress={onSend} />
      ) : (
        <Button
          variant="destructive"
          label={t("techJob.handBack.give")}
          loading={sending}
          disabled={!canSend && outcome?.kind === "empty"}
          onPress={onSend}
        />
      )}
      <Button
        variant={again ? "tinted" : "accent"}
        label={t("techJob.handBack.keep")}
        disabled={sending}
        onPress={onKeep}
      />
    </>
  );
}

/** The state above the prompt: Loading, Empty, Error or Offline (states-job-flow). */
function StateCard({ outcome, sending }: { outcome: Outcome; sending: boolean }) {
  if (sending) {
    return (
      <Card title={t("techJob.handBack.loading.title")} body={t("techJob.handBack.loading.body")} />
    );
  }
  switch (outcome?.kind) {
    case "empty":
      return <Card title={outcome.text} body={t("techJob.handBack.empty.body")} />;
    case "failed":
      return <Card tone="danger" title={outcome.text} body={t("techJob.handBack.error.body")} />;
    case "offline":
      return (
        <Card
          title={t("techJob.handBack.offline.title")}
          body={t("techJob.handBack.offline.body")}
        />
      );
    default:
      return null;
  }
}

function Card({ title, body, tone }: { title: string; body: string; tone?: "danger" }) {
  return (
    <View style={[styles.card, tone === "danger" && styles.cardDanger]} accessibilityRole="alert">
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.muted}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.lg, gap: space.lg },
  heading: { ...textStyles.largeTitle, color: colors.ink },
  sheet: {
    gap: space.lg,
    padding: space.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  title: { ...textStyles.title2, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  rows: { gap: space.md },
  actions: { gap: space.sm, padding: space.lg },
  card: {
    gap: space.sm,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  cardDanger: { backgroundColor: colors.dangerSoft },
  cardTitle: { ...textStyles.headline, color: colors.ink },
});
