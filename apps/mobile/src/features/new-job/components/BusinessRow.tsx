// New job / Details / Business row (design N.1): initial, name, "Business for this job" and a
// chevron when it opens the sheet. Words come from ../business.ts.
import { Icon, radius, space, textStyles, themed, useColors } from "@jovi/ui";
import { Pressable, Text, View } from "react-native";
import type { BusinessRowView } from "../business";

export function BusinessRow({ row, onPress }: { row: BusinessRowView; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole={row.opensSheet ? "button" : undefined}
      accessibilityLabel={row.name ? `${row.name}, ${row.hint}` : row.hint}
      disabled={!row.opensSheet}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.avatar}>
        <Text style={styles.initial}>{row.name?.slice(0, 1).toUpperCase() ?? ""}</Text>
      </View>
      <View style={styles.text}>
        {row.name ? (
          <Text style={styles.name} numberOfLines={1}>
            {row.name}
          </Text>
        ) : null}
        <Text style={styles.hint}>{row.hint}</Text>
      </View>
      {row.opensSheet ? <Icon name="chevron-forward" color={colors.legacy.inkMuted} /> : null}
    </Pressable>
  );
}

const useStyles = themed((colors) => ({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.lg,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.legacy.surface,
  },
  pressed: { opacity: 0.85 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.legacy.accentSoft,
  },
  initial: { ...textStyles.headline, color: colors.legacy.accent },
  text: { flex: 1, gap: space.xs },
  name: { ...textStyles.headline, color: colors.legacy.ink },
  hint: { ...textStyles.callout, color: colors.legacy.inkMuted },
}));
