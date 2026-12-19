// Job type tiles, three to a row; the picked one is dark (design: new-job-new-job-full-form.png).
// Names only for now: the tiles get icons when the app has an icon set.
import type { JobType } from "@jovi/shared";
import { colors, radius, space, textStyles } from "@jovi/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";

export function JobTypeTiles({
  label,
  jobTypes,
  picked,
  onPick,
}: {
  label: string;
  jobTypes: readonly JobType[];
  picked: string | null;
  onPick: (id: string) => void;
}) {
  return (
    <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {jobTypes.map((type) => {
        const on = type.id === picked;
        return (
          <Pressable
            key={type.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onPick(type.id)}
            style={[styles.tile, on && styles.tileOn]}
          >
            <Text numberOfLines={2} style={[styles.name, on && styles.nameOn]}>
              {type.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  tile: {
    flexBasis: "31%",
    flexGrow: 1,
    minHeight: 72,
    alignItems: "center",
    justifyContent: "center",
    padding: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  tileOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  name: { ...textStyles.footnote, color: colors.ink, textAlign: "center" },
  nameOn: { color: colors.surface },
});
