// The offline bar under every tab title (design today-today-empty-and-offline): "You're offline"
// and how many updates wait. Words in ../offline-bar.ts.
import { colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { useOffline } from "../../auth";
import { useWaitingCount } from "../hooks/use-waiting";
import { offlineBar } from "../offline-bar";

export function OfflineBar() {
  const bar = offlineBar({ offline: useOffline(), waiting: useWaitingCount() });
  if (!bar) return null;
  return (
    <View style={styles.bar} accessibilityRole="alert">
      {bar.title ? <Text style={styles.title}>{bar.title}</Text> : null}
      {bar.body ? <Text style={styles.body}>{bar.body}</Text> : null}
      {bar.count ? <Text style={bar.title ? styles.body : styles.title}>{bar.count}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: space.xs, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.soft },
  title: { ...textStyles.headline, color: colors.ink },
  body: { ...textStyles.callout, color: colors.inkMuted },
});
