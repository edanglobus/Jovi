// The finished jobs of today as one line over the ones still to do. A press shows them in their place.
// Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs
import { tokens } from "@jovi/shared";
import { themed } from "@jovi/ui";
import { Pressable, Text } from "react-native";
import { t } from "../../../i18n";
import type { DoneRow } from "../day-list";

export function DoneLine({ row, onPress }: { row: DoneRow; onPress: () => void }) {
  const styles = useStyles();
  const action = t(row.isOpen ? "calendar.hideDone" : "calendar.showDone");
  return (
    <Pressable
      role="button"
      aria-expanded={row.isOpen}
      aria-label={`${row.words}, ${action}`}
      onPress={onPress}
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}
    >
      <Text style={styles.words}>{row.words}</Text>
      <Text style={styles.action}>{action}</Text>
    </Pressable>
  );
}

const useStyles = themed((colors) => ({
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: tokens.radius.sheet,
    backgroundColor: colors.bg.selected,
  },
  pressed: { opacity: 0.7 },
  words: { ...tokens.text.bodySmall, fontWeight: "500", color: colors.text.secondary },
  action: { ...tokens.text.bodySmall, fontWeight: "600", color: colors.text.link },
}));
