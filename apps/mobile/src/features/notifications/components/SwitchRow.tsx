// One category switch; a locked one is on, can't change and says "Always on".
import { colors, space, textStyles } from "@jovi/ui";
import { StyleSheet, Switch, Text, View } from "react-native";
import type { SettingRow } from "../settings";

export function SwitchRow({ row, onChange }: { row: SettingRow; onChange: (on: boolean) => void }) {
  return (
    <View style={styles.row}>
      <View style={styles.words}>
        <Text style={styles.title}>{row.title}</Text>
        {row.note ? <Text style={styles.note}>{row.note}</Text> : null}
      </View>
      <Switch
        accessibilityLabel={row.title}
        value={row.on}
        disabled={row.disabled}
        onValueChange={onChange}
        trackColor={{ true: colors.success, false: colors.separator }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 64,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: colors.surface,
  },
  words: { flex: 1, gap: space.xs },
  title: { ...textStyles.body, color: colors.ink },
  note: { ...textStyles.callout, color: colors.inkMuted },
});
