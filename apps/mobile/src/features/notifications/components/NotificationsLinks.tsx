// The two rows on the Me tab: the notification center and its settings.
import { colors, radius, space, textStyles } from "@jovi/ui";
import { type Href, useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";

const links: { label: string; href: Href }[] = [
  { label: t("notifications.title"), href: "/notifications" },
  { label: t("notifications.settingsTitle"), href: "/notifications/settings" },
];

export function NotificationsLinks() {
  const router = useRouter();
  return (
    <View style={styles.card}>
      {links.map((link, i) => (
        <Pressable
          key={link.label}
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
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 52,
    paddingHorizontal: space.lg,
  },
  line: { borderTopWidth: 1, borderTopColor: colors.separator },
  label: { ...textStyles.body, color: colors.ink, flex: 1 },
  chevron: { ...textStyles.body, color: colors.inkFaint },
});
