// "Job given back. The office can send it again." above the tab bar after a hand-back (B115).
import { colors, radius, space, textStyles } from "@jovi/ui";
import { useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";
import { handBackToast } from "../hand-back-toast";

export function HandBackToast() {
  const text = useSyncExternalStore(handBackToast.listen, handBackToast.read);
  if (!text) return null;
  return (
    <View style={styles.toast} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: "absolute",
    start: space.xl,
    end: space.xl,
    bottom: space.xl,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.ink,
  },
  text: { ...textStyles.callout, color: colors.surface },
});
