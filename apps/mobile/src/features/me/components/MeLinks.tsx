// The Me tab's Account (B44) and Help (B328) rows, same card as the notification rows.
import { colors, radius, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { meLinks } from "../me-links";

export function MeLinks() {
  const router = useRouter();
  return (
    <View style={styles.card}>
      {meLinks.map((link, i) => (
        <Pressable
          key={link.href}
          accessibilityRole="button"
          onPress={() => router.push(link.href)}
          style={[styles.row, i > 0 && styles.line]}
        >
          <Text style={styles.label}>{link.label}</Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      ))}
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
  line: { borderTopWidth: 1, borderTopColor: colors.separator },
  label: { ...textStyles.body, color: colors.ink, flex: 1 },
  chevron: { ...textStyles.body, color: colors.inkFaint },
});
