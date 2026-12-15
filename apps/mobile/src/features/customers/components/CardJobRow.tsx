// One job on the customer card (design Customer detail / Default): job type, date · tech, and
// the status word in a pill.
import type { JobListItem } from "@jovi/shared";
import { colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { type CardStatus, cardJobRow, cardStatus } from "../customers";

const pillLooks: Record<CardStatus, { fill: string; dot: string }> = {
  done: { fill: colors.successSoft, dot: colors.success },
  canceled: { fill: colors.soft, dot: colors.inkMuted },
  open: { fill: colors.accentSoft, dot: colors.accent },
};

export function CardJobRow({ job, timeZone }: { job: JobListItem; timeZone: string }) {
  const row = cardJobRow(job, timeZone);
  const look = pillLooks[cardStatus(job.status)];
  return (
    <View style={styles.row}>
      <View style={styles.what}>
        <Text style={styles.title}>{row.title}</Text>
        <Text style={styles.muted}>{row.subtitle}</Text>
      </View>
      <View style={[styles.pill, { backgroundColor: look.fill }]}>
        <View style={[styles.dot, { backgroundColor: look.dot }]} />
        <Text style={styles.pillText}>{row.status}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  what: { flex: 1, gap: space.xs },
  title: { ...textStyles.body, color: colors.ink },
  muted: { ...textStyles.subhead, color: colors.inkMuted },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
  },
  dot: { width: space.sm, height: space.sm, borderRadius: radius.full },
  pillText: { ...textStyles.subhead, color: colors.ink },
});
