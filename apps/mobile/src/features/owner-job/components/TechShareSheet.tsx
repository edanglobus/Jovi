// Tech share sheet (design S.5 owner-job-tech-share-sheet): Business default or Custom for this
// job with a whole percent stepper, the API's money card and Save share. Words and rules come from
// ../tech-share.ts; the pick and the save from ../hooks/use-tech-share.ts.
import type { JobPercentPreview } from "@jovi/shared";
import { Button, colors, radius, StateCard, space, textStyles } from "@jovi/ui";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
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
          <View style={styles.choices} accessibilityRole="radiogroup">
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: sheet.defaultChoice.picked }}
              onPress={() => share.choose({ kind: "default" })}
              style={[styles.choice, sheet.defaultChoice.picked && styles.choiceOn]}
            >
              <Text style={styles.headline}>{sheet.defaultChoice.label}</Text>
              <Text style={styles.muted}>{sheet.defaultChoice.detail}</Text>
            </Pressable>
            <View style={styles.separator} />
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: sheet.customChoice.picked }}
              onPress={() => share.choose({ kind: "custom", percent: sheet.customChoice.percent })}
              style={[styles.choice, styles.custom, sheet.customChoice.picked && styles.choiceOn]}
            >
              <View style={styles.grow}>
                <Text style={styles.headline}>{sheet.customChoice.label}</Text>
                <Text style={styles.muted}>{sheet.customChoice.hint}</Text>
              </View>
              {sheet.customChoice.picked ? (
                <View style={styles.stepper}>
                  <Step label="−" name={sheet.customChoice.less} onPress={() => share.step(-1)} />
                  <Text style={styles.percent}>{`${sheet.customChoice.percent}%`}</Text>
                  <Step label="+" name={sheet.customChoice.more} onPress={() => share.step(1)} />
                </View>
              ) : null}
            </Pressable>
          </View>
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

function Step({ label, name, onPress }: { label: string; name: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      hitSlop={space.sm}
      onPress={onPress}
      style={styles.step}
    >
      <Text style={styles.stepText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1 },
  sheet: {
    maxHeight: "85%",
    borderTopStartRadius: radius.xl,
    borderTopEndRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  content: { gap: space.lg, padding: space.xl },
  title: { ...textStyles.title2, color: colors.ink },
  headline: { ...textStyles.headline, color: colors.ink },
  body: { ...textStyles.body, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  choices: { borderRadius: radius.lg, backgroundColor: colors.background, overflow: "hidden" },
  choice: { gap: space.xs, padding: space.lg },
  choiceOn: { backgroundColor: colors.accentSoft },
  custom: { flexDirection: "row", alignItems: "center", gap: space.md },
  grow: { flex: 1, gap: space.xs },
  separator: { height: 1, marginHorizontal: space.lg, backgroundColor: colors.separator },
  stepper: { flexDirection: "row", alignItems: "center", gap: space.md },
  step: { padding: space.sm },
  stepText: { ...textStyles.title2, color: colors.accent },
  percent: {
    ...textStyles.title2,
    color: colors.ink,
    minWidth: space.xxxl * 2,
    textAlign: "center",
  },
  money: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.background,
  },
  moneyRow: { flexDirection: "row", justifyContent: "space-between", gap: space.md },
});
