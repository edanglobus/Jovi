// One job on the customer card (design Customer detail / Default): job type, date · tech, and
// the status word with its dot.
import type { JobListItem } from "@jovi/shared";
import { Badge, colors, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { cardJobRow } from "../customers";

export function CardJobRow({ job, timeZone }: { job: JobListItem; timeZone: string }) {
  const row = cardJobRow(job, timeZone);
  return (
    <View style={styles.row}>
      <View style={styles.what}>
        <Text style={styles.title}>{row.title}</Text>
        <Text style={styles.muted}>{row.subtitle}</Text>
      </View>
      <Badge {...row.dot}>{row.status}</Badge>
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
});
