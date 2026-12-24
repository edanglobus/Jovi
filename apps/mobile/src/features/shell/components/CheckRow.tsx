// A row of a GroupCard that says all is well (design/v4/empty-states/phone-today.png): a round green
// check, the words, and what sits at the end (a switch). `on` false: a gray circle.
import { tokens } from "@jovi/shared";
import { Icon } from "@jovi/ui";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

const { bg, fg, status, text } = tokens.color.semantic;

export function CheckRow({
  title,
  line,
  on = true,
  end,
}: {
  title: string;
  line: string;
  on?: boolean;
  end?: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <View aria-hidden style={[styles.mark, !on && styles.off]}>
        <Icon name={on ? "check" : "minus"} size={18} color={on ? status.success : fg.icon} />
      </View>
      <View style={styles.words}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.line}>{line}</Text>
      </View>
      {end}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.space[3],
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[3],
  },
  mark: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: tokens.radius.full,
    backgroundColor: status.successBg,
  },
  off: { backgroundColor: bg.selected },
  words: { flex: 1, minWidth: 0 },
  title: { ...tokens.text.body, fontWeight: "500", color: text.primary },
  line: { ...tokens.text.bodySmall, color: text.tertiary },
});
