// "Job given back. The office can send it again." above the tab bar after a hand-back (B115).
import { tokens } from "@jovi/shared";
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

const { text } = tokens.color.semantic;

const styles = StyleSheet.create({
  toast: {
    position: "absolute",
    start: tokens.space[5],
    end: tokens.space[5],
    bottom: tokens.space[5],
    padding: tokens.space[4],
    borderRadius: tokens.radius.sheet,
    backgroundColor: text.primary,
  },
  text: { ...tokens.text.body, color: text.onAction },
});
