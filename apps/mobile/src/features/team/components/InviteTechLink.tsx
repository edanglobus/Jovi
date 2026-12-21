// The Me tab's "Invite a tech" row (B38), in its own card: only for someone the token lets
// manage the team (display only; the API checks). It moves into Team & roles with that design.
import { colors, radius, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSignedIn } from "../../auth";
import { inviteTechEntry } from "../invite-tech";

export function InviteTechLink() {
  const router = useRouter();
  const signedIn = useSignedIn();
  const entry = signedIn ? inviteTechEntry(signedIn.businesses) : null;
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
