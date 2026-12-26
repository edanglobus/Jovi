// "Job given back. The office can send it again." above the tab bar after a hand-back (B115).

import { tokens } from "@jovi/shared";
import { themed } from "@jovi/ui";
import { useSyncExternalStore } from "react";
import { Text, View } from "react-native";
import { handBackToast } from "../hand-back-toast";

export function HandBackToast() {
  const styles = useStyles();
  const text = useSyncExternalStore(handBackToast.listen, handBackToast.read);
  if (!text) return null;
  return (
    <View style={styles.toast} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const useStyles = themed((colors) => ({
  toast: {
    position: "absolute",
    start: tokens.space[5],
    end: tokens.space[5],
    bottom: tokens.space[5],
    padding: tokens.space[4],
    borderRadius: tokens.radius.sheet,
    borderWidth: 1,
    borderColor: colors.stage.line,
    backgroundColor: colors.stage.back,
  },
  text: { ...tokens.text.body, color: colors.stage.words },
}));
