// Tech share sheet for a job type (design 252:9341): each tech's own share or a custom whole
// percent (ShareChoices), and Save share. Words and rules come from ../job-types.ts; the reads,
// the pick and the save from ../hooks/use-job-types.ts.
import {
  LegacyButton as Button,
  radius,
  ShareChoices,
  StateCard,
  space,
  textStyles,
  themed,
} from "@jovi/ui";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { t } from "../../../i18n";
import { useJobTypeShare } from "../hooks/use-job-types";
import { type JobTypeSaveOutcome, jobTypeShareSheet } from "../job-types";

export function JobTypeShareSheet({
  businessId,
  jobTypeId,
  techPercent,
  onClose,
}: {
  businessId: string;
  jobTypeId: string;
  techPercent: number | null;
  /** The sheet is done: saved, or the job type changed (then with the screen's text). */
  onClose: (done?: JobTypeSaveOutcome) => void;
}) {
  const styles = useStyles();
  const share = useJobTypeShare(businessId, jobTypeId, techPercent);
  const sheet = jobTypeShareSheet({ techPercent, ...share.read }, share.pick);
  const { outcome } = share;
  const close = () => onClose();
  const save = async () => {
    const done = await share.save();
    if (done?.closes) onClose(done);
  };
  const pressSave = () => {
    void save();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("businessSettings.share.close")}
        style={styles.shade}
        onPress={close}
      />
      <View style={styles.sheet}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text accessibilityRole="header" style={styles.title}>
            {sheet.title}
          </Text>
          <Text style={styles.muted}>{sheet.body}</Text>
          <ShareChoices
            follow={sheet.ownChoice}
            custom={sheet.customChoice}
            onPick={(choice) =>
              share.choose(
                choice === "follow"
                  ? { kind: "own" }
                  : { kind: "custom", percent: sheet.customChoice.percent },
              )
            }
            onStep={share.step}
          />
          {outcome && !outcome.closes ? (
            <StateCard
              inline
              tone={outcome.kind === "offline" ? "warning" : "danger"}
              title={outcome.text}
            />
          ) : null}
          <Button
            variant="accent"
            label={sheet.save.label}
            disabled={!sheet.save.on}
            loading={share.saving}
            onPress={pressSave}
          />
        </ScrollView>
      </View>
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  shade: { flex: 1 },
  sheet: {
    maxHeight: "85%",
    borderTopStartRadius: radius.xl,
    borderTopEndRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
    backgroundColor: colors.legacy.surface,
  },
  content: { gap: space.lg, padding: space.xl },
  title: { ...textStyles.title2, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
}));
