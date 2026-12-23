// One job on My schedule (design Today / My schedule / Agenda): time and business on the left;
// job type, address, reminder and status on the right. Long words wrap, never cut.
// A tap opens the job (B88).
import type { NotificationSetting, ScheduleJob } from "@jovi/shared";
import { Badge, colors, space, textStyles } from "@jovi/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { reminderLine, statusPill, timeLabel } from "../schedule";

export function AgendaRow({
  job,
  business,
  settings,
  onOpen,
}: {
  job: ScheduleJob;
  business: { name: string; timeZone: string };
  settings: ReadonlyMap<string, readonly NotificationSetting[]>;
  onOpen: () => void;
}) {
  const { label, ...dot } = statusPill(job.status);
  const reminder = reminderLine(job, business.timeZone, settings);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onOpen}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.when}>
        <Text style={styles.time}>{timeLabel(job, business.timeZone)}</Text>
        <Text style={styles.muted}>{business.name}</Text>
      </View>
      <View style={styles.what}>
        <Text style={styles.headline}>{job.jobType.name}</Text>
        <Text style={styles.muted}>{job.address}</Text>
        {reminder ? <Text style={styles.reminder}>{reminder}</Text> : null}
        <Badge {...dot}>{label}</Badge>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.lg, paddingVertical: space.md },
  pressed: { opacity: 0.6 },
  when: { width: 96, gap: space.xs },
  what: { flex: 1, gap: space.xs, alignItems: "flex-start" },
  time: { ...textStyles.headline, color: colors.ink },
  headline: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.subhead, color: colors.inkMuted },
  reminder: { ...textStyles.subhead, color: colors.accent },
});
