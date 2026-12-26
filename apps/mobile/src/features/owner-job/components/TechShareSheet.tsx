// Tech share sheet (design S.5 owner-job-tech-share-sheet): Business default or Custom for this
// job with a whole percent stepper (ShareChoices), the API's money card and Save share. Words and rules come from
// ../tech-share.ts; the pick and the save from ../hooks/use-tech-share.ts.
import type { JobPercentPreview } from "@jovi/shared";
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
import { useTechShare } from "../hooks/use-tech-share";
import { techShareSheet } from "../tech-share";

export function TechShareSheet({
  businessId,
  jobId,
  saved,
  onClose,
  onLeave,
}: {
  businessId: string;
  jobId: string;
  saved: JobPercentPreview;
  onClose: () => void;
  /** The job closed meanwhile: Owner job goes back to the Jobs list with this text. */
  onLeave: (text: string) => void;
}) {
  const styles = useStyles();
  const share = useTechShare(businessId, jobId, saved);
  const sheet = techShareSheet(share.preview, share.pick);
  const { outcome } = share;
  const save = async () => {
    const done = await share.save();
    if (done?.kind === "closed") onLeave(done.text);
    else if (done?.closes) onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("ownerJob.share.close")}
        style={styles.shade}
        onPress={onClose}
      />
      <View style={styles.sheet}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text accessibilityRole="header" style={styles.title}>
            {sheet.title}
          </Text>
          <Text style={styles.muted}>{sheet.body}</Text>
          <ShareChoices
            follow={sheet.defaultChoice}
            custom={sheet.customChoice}
            onPick={(choice) =>
              share.choose(
                choice === "follow"
                  ? { kind: "default" }
                  : { kind: "custom", percent: sheet.customChoice.percent },
              )
            }
            onStep={share.step}
          />
          {sheet.money ? (
            <View style={styles.money}>
              {sheet.money.lines.map((line, index) => (
                <View key={line.label} style={styles.moneyRow}>
                  <Text style={index === 1 ? styles.body : styles.muted}>{line.label}</Text>
                  <Text style={styles.headline}>{line.amount}</Text>
                </View>
              ))}
            </View>
          ) : null}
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
            onPress={() => void save()}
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
  headline: { ...textStyles.headline, color: colors.legacy.ink },
  body: { ...textStyles.body, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
  money: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.legacy.background,
  },
  moneyRow: { flexDirection: "row", justifyContent: "space-between", gap: space.md },
}));
