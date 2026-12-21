// The Me tab's "Job types" row (B299), in its own card under the Me links: only for someone the
// token lets set split percents (display only; the API checks).
import { colors, radius, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSignedIn } from "../../auth";
import { jobTypesEntry } from "../job-types";

export function JobTypesLink() {
  const router = useRouter();
  const signedIn = useSignedIn();
  const entry = signedIn ? jobTypesEntry(signedIn.businesses) : null;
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
