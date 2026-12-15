// Who gets it (design owner-companion-new-job, Full form): only the "Assign directly" row for now,
// with the tech's name and an X to clear it (B137). The other options come with B79.
import { colors, radius, space, textStyles } from "@jovi/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";

export function WhoGetsIt({ name, onClear }: { name: string; onClear: () => void }) {
  return (
    <View style={styles.row} accessibilityRole="radio" accessibilityState={{ checked: true }}>
      <View style={styles.dot} />
      <View style={styles.fill}>
        <Text style={styles.title}>{t("newJob.assignDirectly")}</Text>
        <Text style={styles.name}>{name}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("newJob.clearTech", { name })}
        hitSlop={space.md}
        onPress={onClear}
        style={styles.clear}
      >
        <Text style={styles.x}>{t("newJob.clearTech.icon")}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  dot: {
    width: 20,
    height: 20,
    borderRadius: radius.full,
    borderWidth: 6,
    borderColor: colors.accent,
    backgroundColor: colors.surface,
  },
  fill: { flex: 1 },
  title: { ...textStyles.headline, color: colors.ink },
  name: { ...textStyles.footnote, color: colors.inkMuted },
  clear: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  x: { ...textStyles.title2, color: colors.inkMuted },
});
