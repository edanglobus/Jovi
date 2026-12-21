// Job type sheet (design 252:9008): the business's job types as radio rows, each with its usual
// length, and Cancel. Rows and words come from ../edit-job.ts; the types from New job's read.
import type { JobDetail } from "@jovi/shared";
import { Button, colors, radius, StateCard, space, textStyles } from "@jovi/ui";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { isOffline } from "../../auth";
import { useJobTypes } from "../../new-job";
import { jobTypeRows, jobTypeSheetWords, type PickedType } from "../edit-job";
import { ownerJobStateCard } from "../owner-job";

export function JobTypeSheet({
  job,
  pickedId,
  onPick,
  onClose,
}: {
  job: JobDetail;
  pickedId: string;
  onPick: (type: PickedType) => void;
  onClose: () => void;
}) {
  const read = useJobTypes(job.businessId);
  const words = jobTypeSheetWords();
  const types = read.data;
  const card = types
    ? null
    : ownerJobStateCard(read.isPending ? "loading" : isOffline(read.error) ? "offline" : "failed");
  // The job's own type may be no longer live: picking it again keeps the job's own.
  const pick = (id: string) => {
    const live = types?.find((type) => type.id === id);
    onPick(live ?? { id, ...job.jobType });
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={words.cancel}
        style={styles.shade}
        onPress={onClose}
      />
      <View style={styles.sheet}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text accessibilityRole="header" style={styles.title}>
            {words.title}
          </Text>
          <Text style={styles.muted}>{words.helper}</Text>
          {card ? (
            <StateCard
              inline
              tone={card.tone}
              title={card.title}
              body={card.body}
              action={
                card.action
                  ? { label: card.action.label, variant: "accent", onPress: () => read.refetch() }
                  : null
              }
            />
          ) : (
            <View style={styles.rows} accessibilityRole="radiogroup">
              {jobTypeRows(job, types ?? [], pickedId).map((row, index) => (
                <Pressable
                  key={row.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: row.picked }}
                  onPress={() => pick(row.id)}
                  style={[styles.row, index > 0 && styles.separated]}
                >
                  <View style={[styles.radio, row.picked && styles.radioOn]}>
                    {row.picked ? <View style={styles.dot} /> : null}
                  </View>
                  <View style={styles.grow}>
                    <Text style={styles.body}>{row.name}</Text>
                    <Text style={styles.muted}>{row.line}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}
          <View style={styles.cancelRow}>
            <Button variant="ghost" size="medium" label={words.cancel} onPress={onClose} />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const RADIO = space.xl;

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
  body: { ...textStyles.body, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  rows: { borderRadius: radius.lg, backgroundColor: colors.background, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: space.lg, padding: space.lg },
  separated: { borderTopWidth: 1, borderTopColor: colors.separator },
  grow: { flex: 1, gap: space.xs },
  radio: {
    width: RADIO,
    height: RADIO,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: colors.separator,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  dot: {
    width: RADIO / 3,
    height: RADIO / 3,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  cancelRow: { alignItems: "center" },
});
