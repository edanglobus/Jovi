// Who gets it (design owner-companion-new-job, Full form): one card of radio rows. Assign directly
// shows the kept tech's name and an X (B137). Rows and choice come from ../who.ts.
import { colors, radius, space, textStyles } from "@jovi/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { type TextKey, t } from "../../../i18n";
import type { Who, WhoOption } from "../who";

const words: Record<Who, { title: TextKey; body: TextKey }> = {
  all: { title: "newJob.who.all", body: "newJob.who.all.body" },
  pick: { title: "newJob.who.pick", body: "newJob.who.pick.body" },
  assign: { title: "newJob.assignDirectly", body: "newJob.who.assign.body" },
  self: { title: "newJob.who.self", body: "newJob.who.self.body" },
};

export function WhoGetsIt({
  options,
  onChoose,
  onClear,
}: {
  options: WhoOption[];
  onChoose: (who: Who) => void;
  onClear: () => void;
}) {
  return (
    <View style={styles.card} accessibilityRole="radiogroup">
      {options.map((option) => (
        <Pressable
          key={option.id}
          accessibilityRole="radio"
          accessibilityState={{ checked: option.selected }}
          onPress={() => onChoose(option.id)}
          style={[styles.row, option.selected && styles.selected]}
        >
          <View style={styles.fill}>
            <Text style={styles.title}>{t(words[option.id].title)}</Text>
            <Text style={styles.body}>{option.name ?? t(words[option.id].body)}</Text>
          </View>
          {option.name ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("newJob.clearTech", { name: option.name })}
              hitSlop={space.md}
              onPress={onClear}
              style={styles.clear}
            >
              <Text style={styles.x}>{t("newJob.clearTech.icon")}</Text>
            </Pressable>
          ) : null}
          <View style={[styles.dot, option.selected && styles.dotOn]} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg },
  selected: { backgroundColor: colors.accentSoft },
  fill: { flex: 1 },
  title: { ...textStyles.headline, color: colors.ink },
  body: { ...textStyles.footnote, color: colors.inkMuted },
  dot: {
    width: 22,
    height: 22,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.separator,
  },
  dotOn: { borderWidth: 0, backgroundColor: colors.accent },
  clear: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  x: { ...textStyles.title2, color: colors.inkMuted },
});
