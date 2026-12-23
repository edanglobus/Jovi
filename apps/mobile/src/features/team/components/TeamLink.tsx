// The Me tab's Team row (B480), in its own card: only for someone the token lets manage the team
// (display only; the API checks). It has the look of the other Me rows until Me moves to v4.
import { colors, radius, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSignedIn } from "../../auth";
import { teamEntry } from "../team";

export function TeamLink() {
  const router = useRouter();
  const signedIn = useSignedIn();
  const entry = signedIn ? teamEntry(signedIn.businesses) : null;
  if (!entry) return null;
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(entry.href)}
        style={styles.row}
      >
        <Text style={styles.label}>{entry.label}</Text>
        <Text style={styles.chevron}>›</Text>
      </Pressable>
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
  row: { flexDirection: "row", alignItems: "center", minHeight: 52, paddingHorizontal: space.lg },
  label: { ...textStyles.body, color: colors.ink, flex: 1 },
  chevron: { ...textStyles.body, color: colors.inkFaint },
});
