// The dark words over the tab bar after something was done, with Undo at the end. Whoever shows it holds the rules.
import { tokens } from "@jovi/shared";
import { radius, space, themed } from "@jovi/ui";
import { Pressable, Text, View } from "react-native";
import { t } from "../../../i18n";

// The Undo text looks small but still takes a 44 pt tap (ui-and-design.md).
const undoHitSlop = 12;

export function UndoToast({
  text,
  isGoodNews,
  undo,
  onUndo,
}: {
  text: string;
  /** A check before the words. */
  isGoodNews: boolean;
  /** Null: nothing to press. */
  undo: "ready" | "sending" | null;
  onUndo: () => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.toast} accessibilityLiveRegion="polite" accessibilityRole="alert">
      {isGoodNews ? <Text style={styles.check}>{t("newJob.sent.icon")}</Text> : null}
      <Text style={styles.text}>{text}</Text>
      {undo === null ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: undo === "sending", busy: undo === "sending" }}
          disabled={undo === "sending"}
          hitSlop={undoHitSlop}
          onPress={onUndo}
          style={({ pressed }) => (pressed || undo === "sending" ? styles.dim : null)}
        >
          <Text style={styles.undo}>{t("newJob.sent.undo")}</Text>
        </Pressable>
      )}
    </View>
  );
}

const useStyles = themed((colors) => ({
  toast: {
    position: "absolute",
    start: space.xl,
    end: space.xl,
    bottom: space.xl,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.stage.line,
    backgroundColor: colors.stage.back,
  },
  check: { ...tokens.text.body, fontWeight: "600", color: colors.stage.success },
  text: { ...tokens.text.bodySmall, color: colors.stage.words, flex: 1 },
  undo: { ...tokens.text.body, fontWeight: "600", color: colors.stage.words },
  dim: { opacity: 0.5 },
}));
