// "Why was the job canceled?" (design job-flow, Cancel job / Reason prompt; Error and Offline
// from states-job-flow). The choice and note live only while this sheet is open: it
// is keyed by job, so a new sheet starts empty. Rules in ../cancel.ts and ../hooks/use-cancel-job.
import {
  LegacyButton as Button,
  PressArea,
  radius,
  StateCard,
  space,
  TextField,
  textStyles,
  themed,
} from "@jovi/ui";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import {
  CANCEL_NOTE_MAX,
  CANCEL_REASONS,
  type CancelChoice,
  type CancelJob,
  cancelHint,
  cancelSheetStart,
} from "../cancel";
import type { CancelCard, CancelView } from "../hooks/use-cancel-job";

function Card({
  card,
  sending,
  onAgain,
  onClose,
}: {
  card: CancelCard;
  sending: boolean;
  onAgain: () => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  if (card.kind === "offline" || card.kind === "failed") {
    const offline = card.kind === "offline";
    return (
      <View style={styles.cardBox}>
        <StateCard
          inline
          tone={offline ? "warning" : "danger"}
          title={offline ? t("board.cancel.offlineTitle") : t("board.cancel.failedTitle")}
          body={card.text}
        />
        <Button
          variant="accent"
          label={offline ? t("board.cancel.checkConnection") : t("board.cancel.tryAgain")}
          loading={sending}
          onPress={onAgain}
        />
        <Button
          variant="ghost"
          label={t("board.cancel.keep")}
          disabled={sending}
          onPress={onClose}
        />
      </View>
    );
  }
  // Already done, or the API refused: nothing to send again.
  return (
    <View style={styles.cardBox}>
      <StateCard inline tone="neutral" title={card.text} />
      <Button variant="accent" label={t("board.cancel.close")} onPress={onClose} />
    </View>
  );
}

export function CancelJobSheet({ cancel }: { cancel: CancelView }) {
  const { job, sending, card } = cancel;
  const userId = useSignedIn()?.userId ?? "";
  return (
    <ReasonSheet
      key={job?.id ?? "closed"}
      job={job}
      hint={job && cancelHint(job, userId)}
      sending={sending}
      card={card}
      onSend={(choice, note) => void cancel.send(choice, note)}
      onAgain={() => void cancel.again()}
      onKeep={cancel.keep}
    />
  );
}

function ReasonSheet({
  job,
  hint,
  sending,
  card,
  onSend,
  onAgain,
  onKeep,
}: {
  job: CancelJob | null;
  hint: string | null;
  sending: boolean;
  card: CancelCard | null;
  onSend: (choice: CancelChoice, note: string) => void;
  onAgain: () => void;
  onKeep: () => void;
}) {
  const styles = useStyles();
  const [form, setForm] = useState(cancelSheetStart);
  return (
    // While a cancel is on its way it can't be undone: Keep, the backdrop and back wait for it.
    <Modal
      visible={job !== null}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!sending) onKeep();
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("board.cancel.keep")}
        accessibilityState={{ disabled: sending }}
        disabled={sending}
        style={styles.shade}
        onPress={onKeep}
      />
      {job ? (
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" style={styles.title}>
              {t("board.cancel.title")}
            </Text>
            {card ? (
              <Card card={card} sending={sending} onAgain={onAgain} onClose={onKeep} />
            ) : (
              <>
                {hint ? <Text style={styles.muted}>{hint}</Text> : null}
                <View
                  style={styles.choices}
                  accessibilityRole="radiogroup"
                  accessibilityLabel={t("board.cancel.reasonLabel")}
                >
                  {CANCEL_REASONS.map((reason) => {
                    const on = reason.value === form.choice;
                    return (
                      <PressArea
                        key={reason.value}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on, disabled: sending }}
                        disabled={sending}
                        onPress={() => setForm((now) => ({ ...now, choice: reason.value }))}
                        style={[styles.choice, on && styles.choiceOn]}
                      >
                        <View style={[styles.dot, on && styles.dotOn]} />
                        <Text style={[styles.choiceText, on && styles.choiceTextOn]}>
                          {t(reason.label)}
                        </Text>
                      </PressArea>
                    );
                  })}
                </View>
                <TextField
                  label={t("board.cancel.note")}
                  value={form.note}
                  onChangeText={(note) => setForm((now) => ({ ...now, note }))}
                  maxLength={CANCEL_NOTE_MAX}
                  // Free text may be personal: keep it out of keyboard prediction.
                  autoCorrect={false}
                  autoComplete="off"
                  editable={!sending}
                  multiline
                />
                <Button
                  variant="destructive"
                  label={sending ? t("board.cancel.sending") : t("board.cancel.send")}
                  loading={sending}
                  onPress={() => onSend(form.choice, form.note)}
                />
                <Button
                  variant="outline"
                  label={t("board.cancel.keep")}
                  disabled={sending}
                  onPress={onKeep}
                />
              </>
            )}
          </ScrollView>
        </View>
      ) : null}
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  shade: { flex: 1 },
  sheet: {
    maxHeight: "90%",
    borderTopStartRadius: radius.lg,
    borderTopEndRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
    backgroundColor: colors.legacy.surface,
  },
  content: { gap: space.lg, padding: space.xl, paddingBottom: space.xxl },
  title: { ...textStyles.title2, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
  choices: { gap: space.sm },
  choice: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
  },
  choiceOn: { borderColor: colors.legacy.accent, backgroundColor: colors.legacy.accentSoft },
  dot: {
    width: 20,
    height: 20,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: colors.legacy.inkMuted,
  },
  dotOn: { borderColor: colors.legacy.accent, backgroundColor: colors.legacy.accent },
  choiceText: { ...textStyles.body, color: colors.legacy.ink },
  choiceTextOn: { ...textStyles.headline, color: colors.legacy.ink },
  cardBox: { gap: space.md },
}));
