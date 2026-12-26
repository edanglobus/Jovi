// Job type sheet (design 252:9008): the business's job types as radio rows, each with its usual
// length, and Cancel. Rows and words come from ../edit-job.ts; the types from New job's read.
import type { JobDetail } from "@jovi/shared";
import { LegacyButton as Button, radius, StateCard, space, textStyles, themed } from "@jovi/ui";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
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
  const styles = useStyles();
  const read = useJobTypes(job.businessId);
  const words = jobTypeSheetWords();
  const types = read.data;
  const card = types
    ? null
    : ownerJobStateCard(read.isPending ? "loading" : isOffline(read.error) ? "offline" : "failed");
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
                card.action ? { label: card.action.label, onPress: () => read.refetch() } : null
              }
            />
          ) : (
            <View style={styles.rows} accessibilityRole="radiogroup">
              {jobTypeRows(job, types ?? [], pickedId).map((row, index) => (
                <Pressable
                  key={row.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: row.picked }}
                  onPress={() => onPick(row.type)}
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
  body: { ...textStyles.body, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
  rows: { borderRadius: radius.lg, backgroundColor: colors.legacy.background, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: space.lg, padding: space.lg },
  separated: { borderTopWidth: 1, borderTopColor: colors.legacy.separator },
  grow: { flex: 1, gap: space.xs },
  radio: {
    width: RADIO,
    height: RADIO,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: colors.legacy.separator,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: colors.legacy.accent, backgroundColor: colors.legacy.accent },
  dot: {
    width: RADIO / 3,
    height: RADIO / 3,
    borderRadius: radius.full,
    backgroundColor: colors.legacy.surface,
  },
  cancelRow: { alignItems: "center" },
}));
