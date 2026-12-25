// A row of a GroupCard that says all is well (design/v4/empty-states/phone-today.png): a round green
// check, the words, and what sits at the end (a switch). `on` false or an `icon`: a gray circle.
import { tokens } from "@jovi/shared";
import { Icon, type IconName } from "@jovi/ui";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

const { bg, fg, status, text } = tokens.color.semantic;

export function CheckRow({
  title,
  line,
  icon,
  on = icon === undefined,
  end,
}: {
  title: string;
  line?: string | undefined;
  /** In place of the check: a row that only tells (design/v4/empty-states/phone-notifications.png). */
  icon?: IconName;
  on?: boolean;
  end?: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <View aria-hidden style={[styles.mark, !on && styles.off]}>
        <Icon
          name={icon ?? (on ? "check" : "minus")}
          size={18}
          color={on ? status.success : fg.icon}
        />
      </View>
      <View style={styles.words}>
        <Text style={styles.title}>{title}</Text>
        {line ? <Text style={styles.line}>{line}</Text> : null}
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
